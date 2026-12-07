import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { requireRole } from "@/lib/auth";
import { readMeter, readTail } from "@/lib/claude";

const dataUrl = z.string().startsWith("data:image/").max(3_000_000);
const Body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("tail"), crop: dataUrl }),
  z.object({ kind: z.literal("meter"), fuelType: z.enum(["avgas", "jet_a"]), totalizerCrop: dataUrl, gallonsCrop: dataUrl }),
]);

export async function POST(req: NextRequest) {
  const denied = await requireRole(req, "tech");
  if (denied) return denied;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad scan request." }, { status: 400 });
  try {
    if (parsed.data.kind === "tail") {
      return NextResponse.json(await readTail(parsed.data.crop));
    }
    const { fuelType, totalizerCrop, gallonsCrop } = parsed.data;
    return NextResponse.json(await readMeter(fuelType, totalizerCrop, gallonsCrop));
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "Scanner is busy. Try again in a moment or type the value." }, { status: 429 });
    }
    if (err instanceof Anthropic.BadRequestError && /credit balance/i.test(err.message)) {
      console.error("OCR out of credit", err.message);
      return NextResponse.json({ error: "The scanner is out of credit. Type the value for now." }, { status: 503 });
    }
    if (err instanceof Anthropic.AuthenticationError) {
      console.error("OCR auth error", err.message);
      return NextResponse.json({ error: "Scanner isn't set up (API key). Type the value for now." }, { status: 503 });
    }
    if (err instanceof Anthropic.APIError) {
      console.error("OCR API error", err.status, err.message);
      return NextResponse.json({ error: "Couldn't read the photo. Retake it or type the value." }, { status: 502 });
    }
    console.error("OCR error", err);
    const message = err instanceof Error ? err.message : "Couldn't read the photo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
