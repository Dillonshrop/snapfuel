"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CameraCapture, CaptureResult, GuideBox } from "@/components/CameraCapture";
import { MeterFace } from "@/components/MeterFace";
import { Segmented } from "@/components/Segmented";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { formatWheels, FuelType, isCompleteReading, readingSpec, roundLastWheel } from "@/lib/meter";
import { isValidTail, normalizeTail } from "@/lib/tail";

const TAIL_BOXES: GuideBox[] = [{ id: "tail", label: "Tail number", x: 0.05, y: 0.4, w: 0.9, h: 0.14 }];
const METER_BOXES: GuideBox[] = [
  { id: "totalizer", label: "Totalizer", x: 0.2, y: 0.3, w: 0.6, h: 0.08 },
  { id: "gallons", label: "Gallons this fueling", x: 0.06, y: 0.43, w: 0.88, h: 0.16 },
];

interface MeterScan {
  totalizer: { wheels: string; fraction: number; legible: boolean };
  gallons: { wheels: string; fraction: number; legible: boolean };
}

type Sheet =
  | { kind: "tail"; photo: string; loading: boolean; candidates: string[]; error?: string }
  | { kind: "meter"; photo: string; loading: boolean; scan?: MeterScan; error?: string };

class AuthLostError extends Error {
  constructor() {
    super("Your sign-in ran out. Sign in again.");
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new AuthLostError();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as T;
}

function StepLabel({ n, title, done, optional }: { n: number | null; title: string; done: boolean; optional?: boolean }) {
  return (
    <div className="flex items-center justify-between mb-2 mt-6">
      <span className="text-sm text-muted">
        {n != null ? `${n} · ` : ""}
        {title}
      </span>
      {optional ? (
        <span className="text-xs text-muted">Optional</span>
      ) : done ? (
        <span className="text-xs text-ok">✓ Done</span>
      ) : (
        <span className="text-xs text-warn">Needed</span>
      )}
    </div>
  );
}

export default function TechPage() {
  const router = useRouter();
  const [fuel, setFuel] = useState<FuelType | null>(null);
  const [tail, setTail] = useState("");
  const [tailPhoto, setTailPhoto] = useState<string | null>(null);
  const [tailOcr, setTailOcr] = useState<string | null>(null);
  const [meter, setMeter] = useState<1 | 2 | null>(null);
  const [gallons, setGallons] = useState<string | null>(null);
  const [totalizer, setTotalizer] = useState<string | null>(null);
  const [meterPhoto, setMeterPhoto] = useState<string | null>(null);
  const [meterOcr, setMeterOcr] = useState<{ gallons: string; totalizer: string; raw: MeterScan } | null>(null);
  const [fsii, setFsii] = useState<boolean | null>(null);
  const [camera, setCamera] = useState<"tail" | "meter" | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const tailNorm = normalizeTail(tail);
  const tailDone = tailNorm.length >= 2;
  const meterDone = fuel === "avgas" || meter != null;
  const gallonsDone = !!fuel && isCompleteReading(gallons, readingSpec(fuel, "gallons"));
  const totalizerDone = !!fuel && isCompleteReading(totalizer, readingSpec(fuel, "totalizer"));
  const numbersDone = gallonsDone && totalizerDone;
  const doneCount = [!!fuel, tailDone, meterDone && !!fuel, numbersDone].filter(Boolean).length;
  const ready = doneCount === 4;

  function errMessage(e: unknown): string {
    if (e instanceof AuthLostError) router.replace("/?role=tech");
    return (e as Error).message;
  }

  function pickFuel(f: FuelType) {
    if (f === fuel) return;
    setFuel(f);
    // Formats differ between trucks, so readings from the other fuel no longer apply.
    setMeter(null);
    setFsii(null);
    setGallons(null);
    setTotalizer(null);
    setMeterPhoto(null);
    setMeterOcr(null);
  }

  async function onTailCapture(r: CaptureResult) {
    setCamera(null);
    // Keep the photo for QA no matter what the scan returns; a new photo replaces the old scan.
    setTailPhoto(r.photo);
    setTailOcr(null);
    setSheet({ kind: "tail", photo: r.photo, loading: true, candidates: [] });
    try {
      const out = await postJson<{ candidates: string[] }>("/api/ocr", { kind: "tail", crop: r.crops.tail });
      setSheet({ kind: "tail", photo: r.photo, loading: false, candidates: out.candidates });
    } catch (e) {
      setSheet({ kind: "tail", photo: r.photo, loading: false, candidates: [], error: errMessage(e) });
    }
  }

  async function onMeterCapture(r: CaptureResult) {
    if (!fuel) return;
    setCamera(null);
    setMeterPhoto(r.photo);
    setMeterOcr(null);
    setSheet({ kind: "meter", photo: r.photo, loading: true });
    try {
      const scan = await postJson<MeterScan>("/api/ocr", {
        kind: "meter",
        fuelType: fuel,
        totalizerCrop: r.crops.totalizer,
        gallonsCrop: r.crops.gallons,
      });
      setSheet({ kind: "meter", photo: r.photo, loading: false, scan });
    } catch (e) {
      setSheet({ kind: "meter", photo: r.photo, loading: false, error: errMessage(e) });
    }
  }

  function useTail(t: string, photo: string) {
    setTail(t);
    setTailOcr(t);
    setTailPhoto(photo);
    setSheet(null);
  }

  function useMeter(scan: MeterScan, photo: string) {
    const g = roundLastWheel(scan.gallons.wheels, scan.gallons.fraction);
    const t = roundLastWheel(scan.totalizer.wheels, scan.totalizer.fraction);
    setGallons(g);
    setTotalizer(t);
    setMeterOcr({ gallons: g, totalizer: t, raw: scan });
    setMeterPhoto(photo);
    setSheet(null);
  }

  function reset() {
    setFuel(null);
    setTail("");
    setTailPhoto(null);
    setTailOcr(null);
    setMeter(null);
    setGallons(null);
    setTotalizer(null);
    setMeterPhoto(null);
    setMeterOcr(null);
    setFsii(null);
    setUploadError(null);
    setDone(null);
  }

  async function upload() {
    if (!ready || !fuel || uploading) return;
    setUploading(true);
    setUploadError(null);
    try {
      await postJson("/api/fuelings", {
        fuelType: fuel,
        tailNumber: tailNorm,
        meter: fuel === "jet_a" ? meter : null,
        gallonsWheels: gallons,
        totalizerWheels: totalizer,
        fsii: fuel === "jet_a" ? fsii : null,
        tailPhoto,
        meterPhoto,
        tailOcr,
        meterOcr: meterOcr?.raw ?? null,
        tailEdited: tailOcr == null || tailOcr !== tailNorm,
        meterEdited: meterOcr == null || meterOcr.gallons !== gallons || meterOcr.totalizer !== totalizer,
      });
      setDone(`${tailNorm} · ${formatWheels(gallons!, readingSpec(fuel, "gallons"))} gal`);
    } catch (e) {
      setUploadError(errMessage(e));
    } finally {
      setUploading(false);
    }
  }

  async function signOut() {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/");
  }

  if (done) {
    return (
      <main data-fuel={fuel ?? undefined} className="min-h-dvh bg-bg text-fg flex flex-col items-center justify-center px-6 text-center gap-4">
        <div className="h-16 w-16 rounded-full bg-ok/15 text-ok flex items-center justify-center text-3xl">✓</div>
        <h1 className="text-xl font-medium">Uploaded</h1>
        <p className="text-muted font-mono">{done}</p>
        <p className="text-muted text-sm">The CSR desk can see it now.</p>
        <button type="button" onClick={reset} className="mt-4 w-full max-w-sm rounded-2xl bg-fuel text-on-fuel py-4 text-lg font-medium">
          Start next fueling
        </button>
      </main>
    );
  }

  const tailWarn = tailDone && !isValidTail(tailNorm);

  return (
    <main data-fuel={fuel ?? undefined} className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 bg-bg/95 backdrop-blur border-b border-line">
        <span aria-hidden className={`absolute inset-x-0 top-0 h-[3px] transition-colors ${fuel ? "bg-fuel" : "bg-transparent"}`} />
        <span className="font-medium text-lg">
          <span className="inline-flex items-center gap-2"><Logo size={22} /> SnapFuel</span>
        </span>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted">{doneCount} of 4 done</span>
          <button type="button" onClick={signOut} className="text-xs text-muted underline">
            Sign out
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-md px-4 pb-36">
        <StepLabel n={1} title="Fuel type" done={!!fuel} />
        <Segmented
          label="Fuel type"
          value={fuel}
          onChange={pickFuel}
          options={[
            { value: "avgas", label: "AvGas", dot: "bg-avgas" },
            { value: "jet_a", label: "Jet A", dot: "bg-jet" },
          ]}
        />

        <StepLabel n={2} title="Tail number" done={tailDone} />
        <div className="flex gap-2">
          <input
            value={tail}
            onChange={(e) => setTail(e.target.value.toUpperCase())}
            placeholder="N172SP"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Tail number"
            className="flex-1 min-w-0 rounded-xl bg-bg border border-line-strong px-4 py-3.5 font-mono text-lg tracking-wider outline-none focus:border-fuel"
          />
          <button
            type="button"
            onClick={() => setCamera("tail")}
            className="rounded-xl bg-fuel text-on-fuel px-4 font-medium"
            aria-label="Scan tail number with camera"
          >
            📷 Scan
          </button>
        </div>
        {tailWarn && <p className="mt-1 text-xs text-warn">That doesn&apos;t look like a usual registration. Check it before uploading.</p>}
        {tailPhoto && <p className="mt-1 text-xs text-muted">Tail photo attached for QA.</p>}

        {fuel === "jet_a" && (
          <>
            <StepLabel n={3} title="Meter" done={meter != null} />
            <Segmented
              label="Meter"
              value={meter}
              onChange={setMeter}
              options={[
                { value: 1, label: "Meter 1" },
                { value: 2, label: "Meter 2" },
              ]}
            />
          </>
        )}

        <StepLabel n={fuel === "jet_a" ? 4 : 3} title="Fuel numbers" done={numbersDone} />
        {fuel ? (
          <>
            <MeterFace
              fuel={fuel}
              gallons={gallons}
              totalizer={totalizer}
              onChange={(field, v) => (field === "gallons" ? setGallons(v) : setTotalizer(v))}
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs text-muted">Tap a counter to type it</span>
              <button type="button" onClick={() => setCamera("meter")} className="rounded-xl bg-fuel text-on-fuel px-4 py-2.5 font-medium">
                📷 Scan meter
              </button>
            </div>
            {meterPhoto && <p className="mt-1 text-xs text-muted">Meter photo attached for QA.</p>}
          </>
        ) : (
          <p className="rounded-xl border border-dashed border-line-strong p-4 text-sm text-muted">Pick the fuel type first.</p>
        )}

        {fuel === "jet_a" && (
          <>
            <StepLabel n={null} title="FSII" done={false} optional />
            <Segmented
              label="FSII"
              value={fsii}
              onChange={(v) => setFsii(v === fsii ? null : v)}
              options={[
                { value: true, label: "Yes" },
                { value: false, label: "No" },
              ]}
            />
          </>
        )}

        <div className="mt-10 flex justify-center">
          <ThemeToggle />
        </div>
      </div>

      <div className="fixed bottom-0 inset-x-0 bg-bg/95 backdrop-blur border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md">
          {uploadError && <p className="mb-2 text-sm text-danger">{uploadError}</p>}
          <button
            type="button"
            onClick={upload}
            disabled={!ready || uploading}
            className="w-full rounded-2xl bg-fuel text-on-fuel py-4 text-lg font-medium disabled:bg-raised disabled:text-faint"
          >
            {uploading ? "Uploading…" : ready ? "Upload" : `Upload · ${4 - doneCount} left`}
          </button>
        </div>
      </div>

      {camera === "tail" && (
        <CameraCapture
          title="Tail number"
          hint="Fit the tail number inside the blue box"
          boxes={TAIL_BOXES}
          onCapture={onTailCapture}
          onClose={() => setCamera(null)}
        />
      )}
      {camera === "meter" && fuel && (
        <CameraCapture
          title={`Meter · ${fuel === "jet_a" ? "Jet A" : "AvGas"}`}
          hint="Small box: totalizer. Large box: gallons this fueling"
          boxes={METER_BOXES}
          onCapture={onMeterCapture}
          onClose={() => setCamera(null)}
        />
      )}

      {sheet && <ResultSheet sheet={sheet} fuel={fuel} onUseTail={useTail} onUseMeter={useMeter} onRetake={() => {
        setCamera(sheet.kind);
        setSheet(null);
      }} onClose={() => setSheet(null)} />}
    </main>
  );
}

function ResultSheet({
  sheet,
  fuel,
  onUseTail,
  onUseMeter,
  onRetake,
  onClose,
}: {
  sheet: Sheet;
  fuel: FuelType | null;
  onUseTail: (t: string, photo: string) => void;
  onUseMeter: (s: MeterScan, photo: string) => void;
  onRetake: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-end" role="dialog" aria-label="Scan result">
      <div className="w-full rounded-t-3xl bg-surface border-t border-line p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[85dvh] overflow-y-auto">
        <div className="mx-auto max-w-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sheet.photo} alt="Captured photo" className="w-full max-h-48 object-cover rounded-xl mb-4" />

          {sheet.loading && <p className="text-center text-muted py-4">Reading the photo…</p>}
          {sheet.error && (
            <div className="text-center py-2">
              <p className="text-danger">{sheet.error}</p>
              <p className="text-sm text-muted mt-1">The photo is still attached. Type the value and it uploads with the photo.</p>
            </div>
          )}

          {sheet.kind === "tail" && !sheet.loading && !sheet.error && (
            <>
              {sheet.candidates.length ? (
                <>
                  <p className="text-sm text-muted mb-2">Tap the tail number to use it</p>
                  <div className="flex flex-col gap-2">
                    {sheet.candidates.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUseTail(c, sheet.photo)}
                        className="rounded-xl bg-raised border border-line-strong py-3 font-mono text-2xl tracking-wider text-ok"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-center text-warn py-2">No tail number found in the box. The photo is still attached.</p>
              )}
            </>
          )}

          {sheet.kind === "meter" && sheet.scan && fuel && (
            <MeterScanSummary scan={sheet.scan} fuel={fuel} />
          )}

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={onRetake} className="rounded-xl border border-line-strong py-3">
              Retake
            </button>
            {sheet.kind === "meter" && sheet.scan ? (
              <button type="button" onClick={() => onUseMeter(sheet.scan!, sheet.photo)} className="rounded-xl bg-fuel text-on-fuel py-3 font-medium">
                Use these numbers
              </button>
            ) : (
              <button type="button" onClick={onClose} className="rounded-xl border border-line-strong py-3">
                Type it instead
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MeterScanSummary({ scan, fuel }: { scan: MeterScan; fuel: FuelType }) {
  const rows = [
    { key: "totalizer" as const, label: "Totalizer" },
    { key: "gallons" as const, label: "Gallons" },
  ];
  return (
    <div className="flex flex-col gap-2">
      {rows.map(({ key, label }) => {
        const spec = readingSpec(fuel, key);
        const r = scan[key];
        const rounded = roundLastWheel(r.wheels, r.fraction);
        const lastDigit = r.wheels.slice(-1);
        const pos = (Number(lastDigit) + r.fraction).toFixed(1);
        return (
          <div key={key} className="rounded-xl bg-raised px-4 py-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted">{label}</span>
              <span className={`font-mono text-2xl ${r.legible ? "text-ok" : "text-warn"}`}>{formatWheels(rounded, spec)}</span>
            </div>
            <p className="text-xs text-muted mt-1">
              {!r.legible
                ? "Hard to read. Check it against the meter."
                : rounded !== r.wheels
                  ? `Last wheel at ${pos}, rounded up from ${formatWheels(r.wheels, spec)}`
                  : r.fraction > 0.05
                    ? `Last wheel at ${pos}, kept at ${lastDigit}`
                    : "Last wheel sitting on its digit"}
            </p>
          </div>
        );
      })}
    </div>
  );
}
