import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { FUELINGS_CHANNEL, PHOTO_BUCKET, supabaseAdmin } from "@/lib/supabaseServer";
import { formatWheels, isCompleteReading, readingSpec, wheelsToNumber } from "@/lib/meter";
import { normalizeTail } from "@/lib/tail";

const jpeg = z.string().startsWith("data:image/jpeg;base64,").max(2_500_000);

const Body = z
  .object({
    fuelType: z.enum(["avgas", "jet_a"]),
    tailNumber: z.string().min(2).max(12),
    meter: z.union([z.literal(1), z.literal(2)]).nullable(),
    gallonsWheels: z.string(),
    totalizerWheels: z.string(),
    fsii: z.boolean().nullable(),
    tailPhoto: jpeg.nullable(),
    meterPhoto: jpeg.nullable(),
    tailOcr: z.string().max(40).nullable(),
    meterOcr: z.unknown().nullable(),
    tailEdited: z.boolean(),
    meterEdited: z.boolean(),
  })
  .superRefine((b, ctx) => {
    if (b.fuelType === "jet_a" && b.meter == null) ctx.addIssue({ code: "custom", message: "Pick Meter 1 or Meter 2." });
    if (!isCompleteReading(b.gallonsWheels, readingSpec(b.fuelType, "gallons")))
      ctx.addIssue({ code: "custom", message: "Gallons reading is incomplete." });
    if (!isCompleteReading(b.totalizerWheels, readingSpec(b.fuelType, "totalizer")))
      ctx.addIssue({ code: "custom", message: "Totalizer reading is incomplete." });
  });

function dataUrlToBytes(url: string): Uint8Array {
  return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
}

export async function POST(req: NextRequest) {
  const denied = await requireRole(req, "tech");
  if (denied) return denied;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the form." }, { status: 400 });
  }
  const b = parsed.data;
  const db = supabaseAdmin();
  const id = crypto.randomUUID();
  const day = new Date().toISOString().slice(0, 10).replaceAll("-", "/");

  async function upload(name: string, url: string | null): Promise<string | null> {
    if (!url) return null;
    const path = `${day}/${id}/${name}.jpg`;
    const { error } = await db.storage.from(PHOTO_BUCKET).upload(path, dataUrlToBytes(url), { contentType: "image/jpeg" });
    if (error) throw new Error(`Photo upload failed: ${error.message}`);
    return path;
  }

  try {
    const [tailPath, meterPath] = await Promise.all([upload("tail", b.tailPhoto), upload("meter", b.meterPhoto)]);
    const gSpec = readingSpec(b.fuelType, "gallons");
    const tSpec = readingSpec(b.fuelType, "totalizer");
    const { error } = await db.from("snapfuel_fuelings").insert({
      id,
      fuel_type: b.fuelType,
      tail_number: normalizeTail(b.tailNumber),
      meter: b.fuelType === "jet_a" ? b.meter : null,
      session_gallons: wheelsToNumber(b.gallonsWheels, gSpec),
      totalizer: wheelsToNumber(b.totalizerWheels, tSpec),
      session_display: formatWheels(b.gallonsWheels, gSpec),
      totalizer_display: formatWheels(b.totalizerWheels, tSpec),
      fsii: b.fuelType === "jet_a" ? b.fsii : null,
      tail_photo_path: tailPath,
      meter_photo_path: meterPath,
      tail_ocr: b.tailOcr,
      meter_ocr: b.meterOcr ?? null,
      tail_edited: b.tailEdited,
      meter_edited: b.meterEdited,
    });
    if (error) throw new Error(error.message);

    // Tell open CSR screens to refresh. The ping carries no fueling data.
    const channel = db.channel(FUELINGS_CHANNEL);
    await channel.httpSend("new", { at: Date.now() }).catch((e: unknown) => console.warn("broadcast failed", e));
    await db.removeChannel(channel);

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("upload error", err);
    return NextResponse.json({ error: "Upload failed. Check your signal and try again." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const denied = await requireRole(req, "csr");
  if (denied) return denied;
  const db = supabaseAdmin();
  const { data, error } = await db.from("snapfuel_fuelings").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Couldn't load fuelings." }, { status: 500 });

  const paths = data.flatMap((r) => [r.tail_photo_path, r.meter_photo_path]).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return NextResponse.json({
    fuelings: data.map((r) => ({
      ...r,
      tail_photo_url: r.tail_photo_path ? urls.get(r.tail_photo_path) ?? null : null,
      meter_photo_url: r.meter_photo_path ? urls.get(r.meter_photo_path) ?? null : null,
    })),
  });
}
