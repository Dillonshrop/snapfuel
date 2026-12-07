import { describe, expect, it } from "vitest";
import {
  formatWheels,
  normalizeWheels,
  parseTypedReading,
  readingSpec,
  roundLastWheel,
  wheelsToNumber,
} from "../src/lib/meter";

describe("readingSpec", () => {
  it("matches the truck formats", () => {
    expect(readingSpec("avgas", "gallons")).toEqual({ wheels: 5, decimals: 1 });
    expect(readingSpec("avgas", "totalizer")).toEqual({ wheels: 8, decimals: 1 });
    expect(readingSpec("jet_a", "gallons")).toEqual({ wheels: 5, decimals: 0 });
    expect(readingSpec("jet_a", "totalizer")).toEqual({ wheels: 8, decimals: 0 });
  });
});

describe("roundLastWheel", () => {
  it("keeps the digit below half a turn", () => {
    expect(roundLastWheel("03644", 0.2)).toBe("03644");
    expect(roundLastWheel("03644", 0.49)).toBe("03644");
  });
  it("rounds up at half a turn or more", () => {
    expect(roundLastWheel("03644", 0.5)).toBe("03645");
    expect(roundLastWheel("00364", 0.8)).toBe("00365");
  });
  it("carries through earlier wheels", () => {
    expect(roundLastWheel("03649", 0.6)).toBe("03650");
    expect(roundLastWheel("00369", 0.7)).toBe("00370");
    expect(roundLastWheel("00999", 0.9)).toBe("01000");
  });
  it("rolls over past all nines like a real counter", () => {
    expect(roundLastWheel("99999", 0.9)).toBe("00000");
  });
  it("leaves the reading alone with no fraction", () => {
    expect(roundLastWheel("03644", null)).toBe("03644");
    expect(roundLastWheel("03644", undefined)).toBe("03644");
  });
});

describe("formatting", () => {
  it("places the AvGas decimal", () => {
    const spec = readingSpec("avgas", "gallons");
    expect(formatWheels("03644", spec)).toBe("0364.4");
    expect(wheelsToNumber("03644", spec)).toBe(364.4);
    expect(formatWheels("00210840", readingSpec("avgas", "totalizer"))).toBe("0021084.0");
  });
  it("has no decimal for Jet A", () => {
    const spec = readingSpec("jet_a", "gallons");
    expect(formatWheels("00364", spec)).toBe("00364");
    expect(wheelsToNumber("00364", spec)).toBe(364);
  });
});

describe("normalizeWheels", () => {
  it("drops everything but digits and pads", () => {
    expect(normalizeWheels("GAL 364", 5)).toBe("00364");
    expect(normalizeWheels("12 34 5678 9", 8)).toBe("23456789");
  });
});

describe("parseTypedReading", () => {
  it("handles typed decimals for AvGas", () => {
    const spec = readingSpec("avgas", "gallons");
    expect(parseTypedReading("364.4", spec)).toBe("03644");
    expect(parseTypedReading("364", spec)).toBe("00364");
    expect(parseTypedReading("42.", spec)).toBe("00420");
  });
  it("handles Jet A whole gallons", () => {
    expect(parseTypedReading("812", readingSpec("jet_a", "gallons"))).toBe("00812");
  });
});
