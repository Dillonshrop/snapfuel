"use client";

export function Segmented<T extends string | number | boolean>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; dot?: string }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl border border-line-strong overflow-hidden">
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
              on ? "bg-fuel text-on-fuel" : "bg-surface text-muted active:bg-raised"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {o.dot && <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${on ? "bg-on-fuel/80" : o.dot}`} />}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
