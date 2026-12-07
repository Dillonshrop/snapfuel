const PATTERNS: RegExp[] = [
  // United States: N + 1-5 characters, starts with 1-9, up to 2 trailing letters (N1, N172SP, N12345)
  /^N(?=[0-9A-Z]{1,5}$)[1-9][0-9]{0,4}[A-Z]{0,2}$/,
  // Prefix-dash registrations: C-DZVP, XB-VIP, G-ABCD, VH-XYZ, 9H-ABC, D-EABC
  /^[A-Z0-9]{1,2}-[A-Z0-9]{2,5}$/,
  // Common no-dash forms: Japan (JA1234, JA01XA), South Korea (HL7xxx)
  /^JA[0-9]{2}[0-9A-Z]{2}$/,
  /^HL[0-9]{4}$/,
];

export function normalizeTail(raw: string): string {
  return (raw ?? "")
    .toUpperCase()
    .replace(/[‐-―−_]/g, "-")
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9-]/g, "");
}

export function isValidTail(raw: string): boolean {
  const t = normalizeTail(raw);
  return t.length >= 2 && PATTERNS.some((p) => p.test(t));
}

/** Pick registration-looking strings out of OCR candidates, best first, without duplicates. */
export function pickTailCandidates(candidates: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of candidates) {
    const t = normalizeTail(c);
    if (!t || seen.has(t) || !isValidTail(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}
