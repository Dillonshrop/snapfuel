export type FuelType = "avgas" | "jet_a";
export type MeterField = "gallons" | "totalizer";

export interface ReadingSpec {
  /** Total number of wheels on the counter. */
  wheels: number;
  /** How many of those wheels sit after the decimal point. */
  decimals: number;
}

/**
 * AvGas: gallons 0000.0, totalizer 0000000.0
 * Jet A: gallons 00000,  totalizer 00000000
 */
export function readingSpec(fuel: FuelType, field: MeterField): ReadingSpec {
  if (fuel === "avgas") {
    return field === "gallons" ? { wheels: 5, decimals: 1 } : { wheels: 8, decimals: 1 };
  }
  return field === "gallons" ? { wheels: 5, decimals: 0 } : { wheels: 8, decimals: 0 };
}

/** Keep digits only, then fit to the wheel count (left-pad with zeros, keep the rightmost wheels). */
export function normalizeWheels(raw: string, wheels: number): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length >= wheels) return digits.slice(-wheels);
  return digits.padStart(wheels, "0");
}

/**
 * Round using the last wheel's position.
 * `lastWheelFraction` is how far (0..1) the last wheel has rolled from the digit shown
 * toward the next one, judged from the tick marks. At 0.5 or more we round up, carrying
 * through earlier wheels like a real counter (it rolls over to all zeros past all nines).
 */
export function roundLastWheel(wheelDigits: string, lastWheelFraction: number | null | undefined): string {
  const wheels = wheelDigits.length;
  if (lastWheelFraction == null || !(lastWheelFraction >= 0.5)) return wheelDigits;
  const chars = wheelDigits.split("");
  for (let i = wheels - 1; i >= 0; i--) {
    if (chars[i] === "9") {
      chars[i] = "0";
    } else {
      chars[i] = String(Number(chars[i]) + 1);
      return chars.join("");
    }
  }
  return chars.join("");
}

/** "00364" -> "00364", "03644" with 1 decimal -> "0364.4" */
export function formatWheels(wheelDigits: string, spec: ReadingSpec): string {
  if (spec.decimals === 0) return wheelDigits;
  const cut = wheelDigits.length - spec.decimals;
  return `${wheelDigits.slice(0, cut)}.${wheelDigits.slice(cut)}`;
}

export function wheelsToNumber(wheelDigits: string, spec: ReadingSpec): number {
  return Number(wheelDigits) / 10 ** spec.decimals;
}

/** Parse what a person typed ("364.4", "0364.4", "3644") into wheel digits. */
export function parseTypedReading(input: string, spec: ReadingSpec): string {
  const clean = input.replace(/[^\d.]/g, "");
  if (spec.decimals > 0 && clean.includes(".")) {
    const [intPart, decPart = ""] = clean.split(".");
    const dec = decPart.replace(/\D/g, "").slice(0, spec.decimals).padEnd(spec.decimals, "0");
    return normalizeWheels(intPart + dec, spec.wheels);
  }
  return normalizeWheels(clean, spec.wheels);
}

export function isCompleteReading(wheelDigits: string | null | undefined, spec: ReadingSpec): boolean {
  return typeof wheelDigits === "string" && new RegExp(`^\\d{${spec.wheels}}$`).test(wheelDigits);
}
