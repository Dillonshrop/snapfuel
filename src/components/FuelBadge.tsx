export type Fuel = "avgas" | "jet_a";
export const FUEL_LABEL: Record<Fuel, string> = { avgas: "AvGas", jet_a: "Jet A" };

/** Fuel label in the fuel's real colour: blue for 100LL AvGas, straw for Jet A. */
export function FuelBadge({ fuel, size = "sm" }: { fuel: Fuel; size?: "sm" | "md" }) {
  const cls = fuel === "avgas" ? "bg-avgas-tint text-avgas-ink" : "bg-jet-tint text-jet-ink";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md font-medium ${size === "md" ? "px-2.5 py-1 text-sm" : "px-1.5 py-0.5 text-[11px]"} ${cls}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${fuel === "avgas" ? "bg-avgas" : "bg-jet"}`} />
      {FUEL_LABEL[fuel]}
    </span>
  );
}
