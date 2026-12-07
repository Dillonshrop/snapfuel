export type Role = "tech" | "csr";
export const SESSION_COOKIE = "sf_session";
const MAX_AGE_SECONDS = 60 * 60 * 14; // one long shift

const enc = new TextEncoder();

async function hmac(data: string): Promise<string> {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) throw new Error("SESSION_SECRET is missing or shorter than 16 characters");
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Buffer.from(sig).toString("base64url");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken(role: Role): Promise<{ token: string; maxAge: number }> {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS;
  const payload = `${role}.${exp}`;
  return { token: `${payload}.${await hmac(payload)}`, maxAge: MAX_AGE_SECONDS };
}

export async function readSessionToken(token: string | undefined | null): Promise<Role | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [role, exp, sig] = parts;
  if (role !== "tech" && role !== "csr") return null;
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return null;
  try {
    return safeEqual(sig, await hmac(`${role}.${exp}`)) ? role : null;
  } catch {
    return null;
  }
}

/** Compare a typed PIN with the configured one without leaking timing. */
export function pinMatches(typed: string, expected: string | undefined): boolean {
  if (!expected) return false;
  return safeEqual(typed.padEnd(64, "\0"), expected.padEnd(64, "\0")) && typed.length === expected.length;
}
