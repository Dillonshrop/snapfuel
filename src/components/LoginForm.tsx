"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";

type Role = "tech" | "csr";

export function LoginForm({ searchParams }: { searchParams: Promise<{ role?: string | string[] }> }) {
  const router = useRouter();
  const initial = use(searchParams).role;
  const [role, setRole] = useState<Role>(initial === "csr" ? "csr" : "tech");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);


  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pin) {
      setError("Enter your PIN.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, pin }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Sign-in failed.");
      router.push(data.redirect);
    } catch (err) {
      setError((err as Error).message);
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh bg-ramp-850 text-slate-100 flex items-center justify-center px-6">
      <form onSubmit={submit} className="w-full max-w-sm flex flex-col gap-5">
        <div className="text-center">
          <div className="text-4xl">⛽</div>
          <h1 className="text-2xl font-medium mt-2">SnapFuel</h1>
          <p className="text-ramp-400 text-sm mt-1">Fuel numbers from the ramp to the desk</p>
        </div>

        <div role="radiogroup" aria-label="Role" className="grid grid-cols-2 rounded-xl border border-ramp-600 overflow-hidden">
          {(
            [
              ["tech", "Line tech"],
              ["csr", "CSR desk"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={role === value}
              onClick={() => setRole(value)}
              className={`py-3.5 font-medium ${role === value ? "bg-snap text-white" : "bg-ramp-900 text-slate-300"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-sm text-ramp-400">PIN</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              setError(null);
            }}
            className="rounded-xl bg-ramp-950 border border-ramp-600 px-4 py-3.5 text-2xl tracking-[0.4em] text-center outline-none focus:border-snap-light"
          />
        </label>
        {error && <p className="text-sm text-red-400 -mt-2">{error}</p>}

        <button type="submit" disabled={busy} className="rounded-2xl bg-snap py-4 text-lg font-medium disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
