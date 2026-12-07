"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabaseBrowser";

interface Fueling {
  id: string;
  created_at: string;
  fuel_type: "avgas" | "jet_a";
  tail_number: string;
  meter: 1 | 2 | null;
  session_gallons: number;
  totalizer: number;
  session_display: string;
  totalizer_display: string;
  fsii: boolean | null;
  tail_photo_url: string | null;
  meter_photo_url: string | null;
  tail_ocr: string | null;
  tail_edited: boolean;
  meter_edited: boolean;
}

const FUEL_LABEL = { avgas: "AvGas", jet_a: "Jet A" } as const;

function time(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function dateTime(iso: string) {
  return new Date(iso).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function gallonsText(f: Fueling) {
  return `${Number(f.session_gallons).toLocaleString(undefined, { maximumFractionDigits: 1 })} gal`;
}

function FuelPill({ type }: { type: Fueling["fuel_type"] }) {
  return (
    <span
      className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${
        type === "jet_a" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"
      }`}
    >
      {FUEL_LABEL[type]}
    </span>
  );
}

export default function CsrPage() {
  const router = useRouter();
  const [items, setItems] = useState<Fueling[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"loading" | "live" | "polling" | "error">("loading");
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState<string | null>(null);
  const knownIds = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/fuelings", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/?role=csr");
        return;
      }
      if (!res.ok) throw new Error();
      const { fuelings } = (await res.json()) as { fuelings: Fueling[] };
      if (knownIds.current) {
        const added = fuelings.filter((f) => !knownIds.current!.has(f.id)).map((f) => f.id);
        if (added.length) {
          setFreshIds((s) => new Set([...s, ...added]));
          setTimeout(() => setFreshIds((s) => new Set([...s].filter((id) => !added.includes(id)))), 15000);
        }
      }
      knownIds.current = new Set(fuelings.map((f) => f.id));
      setItems(fuelings);
      setSelectedId((cur) => cur ?? fuelings[0]?.id ?? null);
      setStatus((s) => (s === "loading" || s === "error" ? "polling" : s));
    } catch {
      setStatus("error");
    }
  }, [router]);

  useEffect(() => {
    load();
    // Fallback refresh in case the live connection drops.
    const poll = setInterval(load, 30000);
    const sb = supabaseBrowser();
    const channel = sb
      ?.channel("snapfuel-fuelings")
      .on("broadcast", { event: "new" }, () => load())
      .subscribe((s) => {
        if (s === "SUBSCRIBED") setStatus("live");
        else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") setStatus("polling");
      });
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      if (sb && channel) sb.removeChannel(channel);
    };
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase().replace(/\s+/g, "");
    return q ? items.filter((f) => f.tail_number.includes(q)) : items;
  }, [items, query]);
  const selected = items.find((f) => f.id === selectedId) ?? null;

  async function signOut() {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/");
  }

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 flex flex-col">
      <header className="flex items-center justify-between px-6 py-3 bg-white border-b border-slate-200">
        <span className="text-lg font-medium">
          <span className="text-snap">⛽</span> SnapFuel <span className="text-slate-400 font-normal">· CSR desk</span>
        </span>
        <div className="flex items-center gap-4 text-sm">
          <span className={status === "live" ? "text-emerald-600" : status === "error" ? "text-red-600" : "text-slate-500"}>
            ● {status === "live" ? "Live" : status === "loading" ? "Loading…" : status === "error" ? "Can't reach server" : "Refreshing every 30 s"}
          </span>
          <button type="button" onClick={signOut} className="text-slate-500 underline">
            Sign out
          </button>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] min-h-0">
        <aside className="bg-white border-r border-slate-200 flex flex-col min-h-0">
          <div className="p-3 border-b border-slate-200">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tail number"
              aria-label="Search tail number"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-snap"
            />
          </div>
          <ul className="flex-1 overflow-y-auto">
            {filtered.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className={`w-full grid grid-cols-[52px_1fr_auto] items-center gap-3 px-4 py-3 text-left border-b border-slate-100 ${
                    f.id === selectedId ? "bg-blue-50" : "hover:bg-slate-50"
                  }`}
                >
                  <span className="text-sm text-slate-500">{time(f.created_at)}</span>
                  <span>
                    <span className="font-mono font-medium">{f.tail_number}</span>
                    {freshIds.has(f.id) && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] text-emerald-700">New</span>}
                    <span className="block mt-0.5">
                      <FuelPill type={f.fuel_type} />
                      {f.meter && <span className="ml-1.5 text-xs text-slate-500">M{f.meter}</span>}
                    </span>
                  </span>
                  <span className="text-sm text-right tabular-nums">{gallonsText(f)}</span>
                </button>
              </li>
            ))}
            {status !== "loading" && filtered.length === 0 && (
              <li className="p-6 text-sm text-slate-500">
                {query ? "No fuelings match that tail number." : "Fuelings appear here the moment a line tech uploads them."}
              </li>
            )}
          </ul>
        </aside>

        <section className="p-6 overflow-y-auto">
          {selected ? (
            <Detail f={selected} onZoom={setZoom} />
          ) : (
            <p className="text-slate-500">{status === "loading" ? "Loading…" : "Select a fueling to see its details."}</p>
          )}
        </section>
      </div>

      {zoom && (
        <button type="button" onClick={() => setZoom(null)} className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-8 cursor-zoom-out" aria-label="Close photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="QA photo, enlarged" className="max-h-full max-w-full rounded-lg" />
        </button>
      )}
    </main>
  );
}

function Detail({ f, onZoom }: { f: Fueling; onZoom: (url: string) => void }) {
  const tiles: { label: string; value: string; wide?: boolean; big?: boolean }[] = [
    { label: "Fuel", value: FUEL_LABEL[f.fuel_type] },
    ...(f.fuel_type === "jet_a" ? [{ label: "Meter", value: `Meter ${f.meter}` }] : []),
    ...(f.fuel_type === "jet_a" ? [{ label: "FSII", value: f.fsii == null ? "Not recorded" : f.fsii ? "Yes" : "No" }] : []),
    { label: "Gallons this fueling", value: f.session_display, big: true },
    { label: "Totalizer", value: f.totalizer_display, big: true, wide: true },
  ];
  return (
    <div className="max-w-3xl">
      <div className="flex items-baseline justify-between gap-4 flex-wrap">
        <h1 className="font-mono text-3xl font-medium">{f.tail_number}</h1>
        <span className="text-slate-500">{dateTime(f.created_at)}</span>
      </div>

      <div className="mt-5 grid grid-cols-2 lg:grid-cols-3 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className={`rounded-xl bg-white border border-slate-200 px-4 py-3 ${t.wide ? "col-span-2" : ""}`}>
            <div className="text-xs text-slate-500">{t.label}</div>
            <div className={`font-mono ${t.big ? "text-3xl" : "text-lg"} mt-0.5`}>{t.value}</div>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-3 text-sm font-medium text-slate-600">QA photos</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Photo
          url={f.tail_photo_url}
          label="Tail"
          note={f.tail_photo_url ? (f.tail_edited ? "Typed or corrected by hand" : "OCR read matched") : "Typed, no photo"}
          warn={f.tail_edited && !!f.tail_photo_url}
          onZoom={onZoom}
        />
        <Photo
          url={f.meter_photo_url}
          label="Meter"
          note={f.meter_photo_url ? (f.meter_edited ? "Typed or corrected by hand" : "OCR read matched") : "Typed, no photo"}
          warn={f.meter_edited && !!f.meter_photo_url}
          onZoom={onZoom}
        />
      </div>
    </div>
  );
}

function Photo({ url, label, note, warn, onZoom }: { url: string | null; label: string; note: string; warn: boolean; onZoom: (u: string) => void }) {
  return (
    <figure>
      {url ? (
        <button type="button" onClick={() => onZoom(url)} className="block w-full cursor-zoom-in" aria-label={`Enlarge ${label} photo`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`${label} photo`} className="w-full h-56 object-cover rounded-xl border border-slate-200 bg-slate-200" />
        </button>
      ) : (
        <div className="w-full h-56 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-sm text-slate-400">No photo</div>
      )}
      <figcaption className="mt-1.5 text-sm text-slate-600">
        {label} · <span className={warn ? "text-amber-700" : url ? "text-emerald-700" : "text-slate-500"}>{note}</span>
      </figcaption>
    </figure>
  );
}
