import { NextRequest, NextResponse } from "next/server";
import { readSessionToken, Role, SESSION_COOKIE } from "./session";

/** Returns null if the request has the given role, otherwise a 401 response to send back. */
export async function requireRole(req: NextRequest, role: Role): Promise<NextResponse | null> {
  const have = await readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (have !== role) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return null;
}
