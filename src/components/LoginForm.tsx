"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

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
    <main className="min-h-dvh bg-bg text-fg flex items-center justify-center px-6">
      <form onSubmit={submit} className="w-full max-w-sm flex flex-col gap-5">
        <div className="text-center">
          <div className="flex justify-center"><Logo size={44} /></div>
          <h1 className="text-2xl font-medium mt-2">SnapFuel</h1>
          <p className="text-muted text-sm mt-1">Fuel numbers from the ramp to the desk</p>
        </div>

        <div role="radiogroup" aria-label="Role" className="grid grid-cols-2 rounded-xl border border-line-strong overflow-hidden">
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
              className={`py-3.5 font-medium ${role === value ? "bg-fuel text-on-fuel" : "bg-surface text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-sm text-muted">PIN</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              setError(null);
            }}
            className="rounded-xl bg-bg border border-line-strong px-4 py-3.5 text-2xl tracking-[0.4em] text-center outline-none focus:border-fuel"
          />
        </label>
        {error && <p className="text-sm text-danger -mt-2">{error}</p>}

        <button type="submit" disabled={busy} className="rounded-2xl bg-fuel text-on-fuel py-4 text-lg font-medium disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <div className="flex justify-center pt-4">
          <ThemeToggle />
        </div>
      </form>
    </main>
  );
}
