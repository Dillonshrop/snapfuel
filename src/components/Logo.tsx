/** Two drops: blue for AvGas, straw for Jet A. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span aria-hidden style={{ width: size, height: size }} className="relative inline-flex shrink-0 rounded-md bg-raised">
      <span className="absolute left-[18%] top-[18%] h-[36%] w-[36%] rounded-full bg-avgas" />
      <span className="absolute right-[18%] bottom-[18%] h-[36%] w-[36%] rounded-full bg-jet" />
    </span>
  );
}
