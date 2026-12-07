"use client";

import { useRef, useState } from "react";
import { FuelType, MeterField, readingSpec } from "@/lib/meter";

/** Tick marks like the ones printed beside the last wheel of a mechanical meter. */
function Ticks({ big }: { big: boolean }) {
  return (
    <span aria-hidden className={`flex flex-col justify-between ${big ? "h-12 ml-1" : "h-5 ml-0.5"}`}>
      {Array.from({ length: big ? 9 : 5 }).map((_, i) => (
        <span key={i} className={`block bg-white/70 h-px ${i % 2 === 0 ? (big ? "w-2.5" : "w-1.5") : big ? "w-1.5" : "w-1"}`} />
      ))}
    </span>
  );
}

function Counter({
  fuel,
  field,
  value,
  active,
  onActivate,
}: {
  fuel: FuelType;
  field: MeterField;
  value: string | null;
  active: boolean;
  onActivate: () => void;
}) {
  const spec = readingSpec(fuel, field);
  const big = field === "gallons";
  const shown = (value ?? "").padStart(spec.wheels, "0");
  const empty = value == null;
  return (
    <button
      type="button"
      onClick={onActivate}
      aria-label={`${field === "gallons" ? "Gallons this fueling" : "Totalizer"}: ${empty ? "not entered" : shown}. Tap to type.`}
      className={`flex items-center justify-center rounded-md px-1.5 py-1 outline-none transition-shadow ${
        active ? "ring-2 ring-snap-light" : ""
      }`}
    >
      {shown.split("").map((d, i) => {
        const isDecimalStart = spec.decimals > 0 && i === spec.wheels - spec.decimals;
        const isLast = i === spec.wheels - 1;
        return (
          <span key={i} className="flex items-center">
            {isDecimalStart && <span className={`text-white ${big ? "text-3xl mx-0.5" : "text-sm"}`}>.</span>}
            <span
              className={`inline-flex items-center justify-center font-mono rounded-[3px] border ${
                big ? "w-10 h-14 text-4xl mx-[3px]" : "w-4 h-6 text-sm mx-px"
              } ${spec.decimals > 0 && isLast ? "bg-white text-black border-white" : "bg-[#141414] text-white border-[#3a3a3a]"} ${
                empty ? "opacity-35" : ""
              }`}
            >
              {d}
            </span>
            {isLast && <Ticks big={big} />}
          </span>
        );
      })}
    </button>
  );
}

/**
 * Looks like a fuel truck's meter. Tap a counter and type: digits enter from the right
 * like a register, backspace removes the last one.
 */
export function MeterFace({
  fuel,
  gallons,
  totalizer,
  onChange,
}: {
  fuel: FuelType;
  gallons: string | null;
  totalizer: string | null;
  onChange: (field: MeterField, wheels: string | null) => void;
}) {
  const [active, setActive] = useState<MeterField | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function activate(field: MeterField) {
    setActive(field);
    // Focus synchronously so mobile keyboards open on the tap.
    inputRef.current?.focus();
  }

  const spec = active ? readingSpec(fuel, active) : null;
  const current = active === "gallons" ? gallons : active === "totalizer" ? totalizer : null;
  const typed = current ? current.replace(/^0+(?=\d)/, "") : "";

  return (
    <div>
      <div className="rounded-lg bg-[#050505] border border-[#333] px-2 pt-2 pb-3 select-none">
        <div className="flex items-center justify-between text-[10px] tracking-[0.2em] text-neutral-400 px-1">
          <span>TOTALIZER</span>
          <Counter fuel={fuel} field="totalizer" value={totalizer} active={active === "totalizer"} onActivate={() => activate("totalizer")} />
        </div>
        <div className="text-center text-neutral-200 tracking-[0.35em] text-sm mt-1">GALLONS</div>
        <div className="flex justify-center mt-1">
          <Counter fuel={fuel} field="gallons" value={gallons} active={active === "gallons"} onActivate={() => activate("gallons")} />
        </div>
      </div>
      <input
        ref={inputRef}
        aria-label={active === "totalizer" ? "Type the totalizer" : "Type the gallons"}
        inputMode="numeric"
        autoComplete="off"
        className="sr-only"
        value={typed}
        onBlur={() => setActive(null)}
        onChange={(e) => {
          if (!active || !spec) return;
          const digits = e.target.value.replace(/\D/g, "").slice(-spec.wheels);
          onChange(active, digits ? digits.padStart(spec.wheels, "0") : null);
        }}
      />
      {active && (
        <p className="mt-1 text-xs text-snap-light">
          Typing the {active === "gallons" ? "gallons" : "totalizer"}
          {spec && spec.decimals > 0 ? " (last digit is tenths)" : ""}.
        </p>
      )}
    </div>
  );
}
