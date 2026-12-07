"use client";

export function Segmented<T extends string | number | boolean>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl border border-ramp-600 overflow-hidden">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`flex-1 py-3.5 text-base font-medium transition-colors ${
              on ? "bg-snap text-white" : "bg-ramp-900 text-slate-300 active:bg-ramp-800"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
