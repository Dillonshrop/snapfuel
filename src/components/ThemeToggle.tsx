"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY as KEY } from "@/lib/theme";

type Theme = "dark" | "light";

function read(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}
function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

function applyTheme(next: Theme) {
  const root = document.documentElement;
  if (next === "light") root.setAttribute("data-theme", "light");
  else root.removeAttribute("data-theme");
  try {
    localStorage.setItem(KEY, next);
  } catch {}
}

/** Small dark/light switch. Dark is the default; the choice is remembered on this device. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "dark");
  return (
    <div role="radiogroup" aria-label="Theme" className={`inline-flex items-center gap-0.5 rounded-full border border-line p-0.5 text-[11px] ${className}`}>
      {(["dark", "light"] as const).map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={theme === t}
          onClick={() => applyTheme(t)}
          className={`rounded-full px-2.5 py-1 capitalize transition-colors ${
            theme === t ? "bg-raised text-fg" : "text-faint hover:text-muted"
          }`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

