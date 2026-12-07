import { describe, expect, it } from "vitest";
import { isValidTail, normalizeTail, pickTailCandidates } from "../src/lib/tail";

describe("isValidTail", () => {
  it.each(["N172SP", "N1", "N12345", "N451TX", "XB-VIP", "C-DZVP", "G-ABCD", "VH-XYZ", "9H-ABC", "JA01XA", "HL7712"])(
    "accepts %s",
    (t) => expect(isValidTail(t)).toBe(true),
  );
  it.each(["N0123", "N123456", "NABC", "CESSNA", "172", "", "XB--VIP", "ABC-DEFGHIJ"])("rejects %s", (t) =>
    expect(isValidTail(t)).toBe(false),
  );
});

describe("normalizeTail", () => {
  it("uppercases and cleans", () => {
    expect(normalizeTail(" n172sp ")).toBe("N172SP");
    expect(normalizeTail("c–dzvp")).toBe("C-DZVP");
  });
});

describe("pickTailCandidates", () => {
  it("keeps registrations only, no duplicates", () => {
    expect(pickTailCandidates(["CESSNA", "n172sp", "N172SP", "SKYHAWK", "XB-VIP"])).toEqual(["N172SP", "XB-VIP"]);
  });
});
