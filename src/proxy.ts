import { NextRequest, NextResponse } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session";

export async function proxy(req: NextRequest) {
  const role = await readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  const path = req.nextUrl.pathname;
  const need = path.startsWith("/tech") ? "tech" : path.startsWith("/csr") ? "csr" : null;
  if (need && role !== need) {
    const url = new URL("/", req.url);
    url.searchParams.set("role", need);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/tech/:path*", "/csr/:path*"] };
