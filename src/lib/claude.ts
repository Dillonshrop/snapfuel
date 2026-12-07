import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { FuelType, normalizeWheels, readingSpec } from "./meter";
import { pickTailCandidates } from "./tail";

const MODEL = "claude-sonnet-5-5";
let client: Anthropic | null = null;
function anthropic(): Anthropic {
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

type JpegDataUrl = string;

function imageBlock(dataUrl: JpegDataUrl): Anthropic.Beta.BetaImageBlockParam {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Expected a base64 image data URL");
  return { type: "image", source: { type: "base64", media_type: m[1] as "image/jpeg", data: m[2] } };
}

async function runVision<T extends z.ZodType>(schema: T, content: Anthropic.Beta.BetaContentBlockParam[]) {
  const response = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) {
    throw new Error("The photo couldn't be read. Retake it or type the value.");
  }
  return response.parsed_output as z.infer<T>;
}

const TailSchema = z.object({
  candidates: z.array(z.string()).describe("Aircraft registrations visible in the image, most prominent first"),
});

export async function readTail(crop: JpegDataUrl): Promise<{ candidates: string[]; raw: string[] }> {
  const out = await runVision(TailSchema, [
    imageBlock(crop),
    {
      type: "text",
      text:
        "This is a crop of an aircraft fuselage or tail. List only text that is an aircraft registration " +
        "(tail number), such as N172SP, XB-VIP, C-DZVP, G-ABCD. Copy dashes exactly as painted. Ignore airline " +
        "names, logos, model names, and any other words. Return an empty list if no registration is visible.",
    },
  ]);
  return { candidates: pickTailCandidates(out.candidates), raw: out.candidates };
}

const WheelReading = z.object({
  wheels: z.string().describe("Digits shown on each wheel, left to right, digits only. For a wheel caught between two digits, use the lower (outgoing) digit."),
  last_wheel_fraction: z
    .number()
    .describe("How far the rightmost wheel has rolled from its shown digit toward the next digit, 0 to 1, judged from the tick marks and how much of each digit is visible."),
  legible: z.boolean(),
});

const MeterSchema = z.object({ totalizer: WheelReading, gallons: WheelReading });

export interface MeterRead {
  totalizer: { wheels: string; fraction: number; legible: boolean };
  gallons: { wheels: string; fraction: number; legible: boolean };
}

export async function readMeter(fuel: FuelType, totalizerCrop: JpegDataUrl, gallonsCrop: JpegDataUrl): Promise<MeterRead> {
  const tSpec = readingSpec(fuel, "totalizer");
  const gSpec = readingSpec(fuel, "gallons");
  const out = await runVision(MeterSchema, [
    { type: "text", text: "Image 1: the small continuous totalizer counter." },
    imageBlock(totalizerCrop),
    { type: "text", text: "Image 2: the large gallons counter for this fueling." },
    imageBlock(gallonsCrop),
    {
      type: "text",
      text:
        `These are crops of a mechanical fuel-truck meter. Read numbers only and ignore every letter, label and logo. ` +
        `The totalizer has ${tSpec.wheels} wheels and the gallons counter has ${gSpec.wheels} wheels` +
        (gSpec.decimals ? " (the last wheel of each is tenths of a gallon; do not include a decimal point)." : ".") +
        ` Report each wheel's digit left to right. The rightmost wheel is often between two digits: give its lower digit and ` +
        `estimate from the tick marks how far (0 to 1) it has rolled toward the next digit. Mark a counter not legible if you can't read it.`,
    },
  ]);
  const clamp = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
  return {
    totalizer: { wheels: normalizeWheels(out.totalizer.wheels, tSpec.wheels), fraction: clamp(out.totalizer.last_wheel_fraction), legible: out.totalizer.legible },
    gallons: { wheels: normalizeWheels(out.gallons.wheels, gSpec.wheels), fraction: clamp(out.gallons.last_wheel_fraction), legible: out.gallons.legible },
  };
}
