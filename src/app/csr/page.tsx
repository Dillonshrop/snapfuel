"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabaseBrowser";
import { Fuel, FuelBadge, FUEL_LABEL } from "@/components/FuelBadge";
import { ThemeToggle } from "@/components/ThemeToggle";

interface Fueling {
  id: string;
  created_at: string;
  fuel_type: Fuel;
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

type Filter = "all" | Fuel;

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const fullTime = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const gal = (n: number) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 1 });

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export default function CsrPage() {
  const router = useRouter();
  const [items, setItems] = useState<Fueling[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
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
          setTimeout(() => setFreshIds((s) => new Set([...s].filter((id) => !added.includes(id)))), 20000);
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
    return items.filter((f) => (filter === "all" || f.fuel_type === filter) && (!q || f.tail_number.includes(q)));
  }, [items, query, filter]);

  const rows = useMemo(
    () =>
      filtered.map((f, i) => {
        const day = dayLabel(f.created_at);
        return { f, day, showDay: i === 0 || dayLabel(filtered[i - 1].created_at) !== day };
      }),
    [filtered],
  );

  const today = useMemo(() => {
    const todays = items.filter((f) => dayLabel(f.created_at) === "Today");
    const sum = (fuel: Fuel) => todays.filter((f) => f.fuel_type === fuel).reduce((n, f) => n + Number(f.session_gallons), 0);
    return { count: todays.length, avgas: sum("avgas"), jet: sum("jet_a") };
  }, [items]);

  const selected = items.find((f) => f.id === selectedId) ?? null;

  // Arrow keys move through the list when not typing in the search box.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
      e.preventDefault();
      const i = filtered.findIndex((f) => f.id === selectedId);
      const next = filtered[Math.min(filtered.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next) setSelectedId(next.id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered, selectedId]);

  async function signOut() {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/");
  }

  return (
    <main className="h-dvh flex flex-col bg-bg text-fg">
      <header className="flex items-center justify-between gap-4 px-5 h-14 border-b border-line bg-surface">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="font-medium tracking-tight">SnapFuel</span>
          <span className="text-faint">/</span>
          <span className="text-muted text-sm">CSR desk</span>
        </div>
        <div className="flex items-center gap-6">
          <Stat label="Today" value={String(today.count)} unit={today.count === 1 ? "fueling" : "fuelings"} />
          <Stat label="AvGas" value={gal(today.avgas)} unit="gal" dot="bg-avgas" />
          <Stat label="Jet A" value={gal(today.jet)} unit="gal" dot="bg-jet" />
          <LiveDot status={status} />
        </div>
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <aside className="flex flex-col min-h-0 border-r border-line bg-surface">
          <div className="p-3 space-y-2 border-b border-line">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tail number"
              aria-label="Search tail number"
              className="w-full h-9 rounded-lg bg-surface-2 border border-line px-3 text-sm placeholder:text-faint outline-none focus:border-line-strong"
            />
            <div role="radiogroup" aria-label="Filter by fuel" className="flex gap-1">
              {(["all", "avgas", "jet_a"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={filter === f}
                  onClick={() => setFilter(f)}
                  className={`flex-1 h-7 rounded-md text-xs font-medium transition-colors ${
                    filter === f
                      ? f === "avgas"
                        ? "bg-avgas-tint text-avgas-ink"
                        : f === "jet_a"
                          ? "bg-jet-tint text-jet-ink"
                          : "bg-raised text-fg"
                      : "text-muted hover:bg-surface-2"
                  }`}
                >
                  {f === "all" ? "All" : FUEL_LABEL[f]}
                </button>
              ))}
            </div>
          </div>

          <ul className="flex-1 overflow-y-auto">
            {rows.map(({ f, day, showDay }) => {
              const active = f.id === selectedId;
              return (
                <li key={f.id}>
                  {showDay && <div className="sticky top-0 z-[1] bg-surface/95 backdrop-blur px-4 pt-3 pb-1 text-[11px] font-medium text-faint uppercase tracking-wider">{day}</div>}
                  <button
                    type="button"
                    onClick={() => setSelectedId(f.id)}
                    className={`relative w-full flex items-center gap-3 pl-4 pr-3 py-2.5 text-left transition-colors ${
                      active ? "bg-raised" : "hover:bg-surface-2"
                    }`}
                  >
                    <span aria-hidden className={`absolute left-0 top-2 bottom-2 w-[3px] rounded-r ${f.fuel_type === "avgas" ? "bg-avgas" : "bg-jet"}`} />
                    <span className="w-[4.25rem] shrink-0 whitespace-nowrap text-xs text-muted tabular">{time(f.created_at)}</span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-sm font-medium truncate">{f.tail_number}</span>
                        {freshIds.has(f.id) && <span className="rounded px-1 text-[10px] font-medium bg-ok/15 text-ok">NEW</span>}
                      </span>
                      <span className="text-[11px] text-faint">
                        {FUEL_LABEL[f.fuel_type]}
                        {f.meter ? ` · Meter ${f.meter}` : ""}
                      </span>
                    </span>
                    <span className="text-sm tabular text-right">
                      {gal(f.session_gallons)}
                      <span className="text-faint text-xs"> gal</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {status !== "loading" && filtered.length === 0 && (
              <li className="p-6 text-sm text-muted">
                {query || filter !== "all" ? "No fuelings match." : "Fuelings appear here the moment a line tech uploads them."}
              </li>
            )}
          </ul>

          <div className="flex items-center justify-between px-3 py-2.5 border-t border-line">
            <ThemeToggle />
            <button type="button" onClick={signOut} className="text-xs text-faint hover:text-muted">
              Sign out
            </button>
          </div>
        </aside>

        <section className="min-h-0 overflow-y-auto">
          {selected ? (
            <Detail f={selected} onZoom={setZoom} />
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-muted">
              {status === "loading" ? "Loading…" : "Select a fueling to see its details."}
            </div>
          )}
        </section>
      </div>

      {zoom && (
        <button type="button" onClick={() => setZoom(null)} className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-8 cursor-zoom-out" aria-label="Close photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="QA photo, enlarged" className="max-h-full max-w-full rounded-lg" />
        </button>
      )}
    </main>
  );
}

function Logo() {
  return (
    <span aria-hidden className="relative inline-flex h-6 w-6 items-center justify-center rounded-md bg-raised">
      <span className="absolute left-1 top-1 h-2 w-2 rounded-full bg-avgas" />
      <span className="absolute right-1 bottom-1 h-2 w-2 rounded-full bg-jet" />
    </span>
  );
}

function Stat({ label, value, unit, dot }: { label: string; value: string; unit: string; dot?: string }) {
  return (
    <div className="hidden lg:flex items-baseline gap-1.5">
      {dot && <span aria-hidden className={`h-2 w-2 rounded-full self-center ${dot}`} />}
      <span className="text-xs text-faint">{label}</span>
      <span className="text-sm font-medium tabular">{value}</span>
      <span className="text-xs text-faint">{unit}</span>
    </div>
  );
}

function LiveDot({ status }: { status: "loading" | "live" | "polling" | "error" }) {
  const map = {
    live: ["bg-ok", "Live"],
    polling: ["bg-warn", "Refreshing every 30 s"],
    error: ["bg-danger", "Can't reach server"],
    loading: ["bg-faint", "Connecting…"],
  } as const;
  const [dot, text] = map[status];
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <span className="relative flex h-2 w-2">
        {status === "live" && <span className={`absolute inset-0 rounded-full ${dot} opacity-60 animate-ping`} />}
        <span className={`relative h-2 w-2 rounded-full ${dot}`} />
      </span>
      {text}
    </span>
  );
}

function Detail({ f, onZoom }: { f: Fueling; onZoom: (url: string) => void }) {
  const jet = f.fuel_type === "jet_a";
  return (
    <div data-fuel={f.fuel_type} className="max-w-4xl px-8 py-7">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-4xl font-medium tracking-tight">{f.tail_number}</h1>
            <FuelBadge fuel={f.fuel_type} size="md" />
          </div>
          <p className="mt-1.5 text-sm text-muted">{fullTime(f.created_at)}</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
        <div className="bg-surface px-5 py-4">
          <div className="text-xs text-muted">Gallons this fueling</div>
          <div className="mt-1 font-mono text-4xl tabular text-fuel-ink">{f.session_display}</div>
        </div>
        <div className="bg-surface px-5 py-4">
          <div className="text-xs text-muted">Totalizer</div>
          <div className="mt-1 font-mono text-4xl tabular">{f.totalizer_display}</div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-3">
        <Field label="Fuel" value={FUEL_LABEL[f.fuel_type]} />
        <Field label="Meter" value={jet ? `Meter ${f.meter}` : "—"} />
        <Field label="FSII" value={!jet ? "—" : f.fsii == null ? "Not recorded" : f.fsii ? "Yes" : "No"} />
      </dl>

      <h2 className="mt-8 mb-3 text-xs font-medium uppercase tracking-wider text-faint">QA photos</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Photo url={f.tail_photo_url} label="Tail" edited={f.tail_edited} onZoom={onZoom} />
        <Photo url={f.meter_photo_url} label="Meter" edited={f.meter_edited} onZoom={onZoom} />
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{value}</dd>
    </div>
  );
}

function Photo({ url, label, edited, onZoom }: { url: string | null; label: string; edited: boolean; onZoom: (u: string) => void }) {
  const note = !url ? "Typed, no photo" : edited ? "Typed or corrected by hand" : "OCR read matched";
  const tone = !url ? "text-faint" : edited ? "text-warn" : "text-ok";
  return (
    <figure className="overflow-hidden rounded-xl border border-line bg-surface">
      {url ? (
        <button type="button" onClick={() => onZoom(url)} className="block w-full cursor-zoom-in" aria-label={`Enlarge ${label} photo`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`${label} photo`} className="w-full h-60 object-cover bg-raised" />
        </button>
      ) : (
        <div className="w-full h-60 flex items-center justify-center text-sm text-faint bg-surface-2">No photo</div>
      )}
      <figcaption className="flex items-center justify-between px-4 py-2.5 text-sm">
        <span className="font-medium">{label}</span>
        <span className={`text-xs ${tone}`}>{note}</span>
      </figcaption>
    </figure>
  );
}
