import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, pinMatches, Role, SESSION_COOKIE } from "@/lib/session";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { role?: string; pin?: string } | null;
  const role = body?.role as Role | undefined;
  const pin = String(body?.pin ?? "");
  if (role !== "tech" && role !== "csr") return NextResponse.json({ error: "Pick a role." }, { status: 400 });
  const expected = role === "tech" ? process.env.TECH_PIN : process.env.CSR_PIN;
  if (!expected) return NextResponse.json({ error: "This role's PIN isn't set up yet." }, { status: 500 });
  if (!pinMatches(pin, expected)) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "That PIN didn't match. Try again." }, { status: 401 });
  }
  const { token, maxAge } = await createSessionToken(role);
  const res = NextResponse.json({ ok: true, redirect: role === "tech" ? "/tech" : "/csr" });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  return res;
}
