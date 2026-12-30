import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatIban, ibanSchema } from "./iban.js";

// Made up: no bank has the code XX.
const IBAN = "GE57XX0000000000001234";

describe("ibanSchema", () => {
  it.each([
    IBAN,
    "GE57 XX00 0000 0000 0012 34",
    " ge57-xx00-0000-0000-0012-34\n",
    // The example of the ISO 13616 registry.
    "GE29NB0000000101904917",
  ])("accepts %j and gives it without spaces", (value) => {
    expect(ibanSchema.parse(value)).toMatch(/^GE\d{2}[A-Z]{2}\d{16}$/);
  });

  it.each([
    ["nothing", ""],
    ["a missing digit", IBAN.slice(0, -1)],
    ["an extra digit", `${IBAN}0`],
    ["a letter in the account", "GE57XX000000000000123A"],
    ["a digit in the bank code", "GE57X00000000000001234"],
    ["a wrong checksum", "GE58XX0000000000001234"],
    ["another country", "DE89370400440532013000"],
  ])("refuses %s", (_name, value) => {
    expect(ibanSchema.safeParse(value).success).toBe(false);
  });

  it("notices any single wrong digit", async () => {
    const digitAt = fc.integer({ min: 6, max: IBAN.length - 1 });
    await fc.assert(
      fc.property(digitAt, fc.integer({ min: 1, max: 9 }), (index, shift) => {
        const wrong = (Number(IBAN[index]) + shift) % 10;
        const changed = IBAN.slice(0, index) + String(wrong) + IBAN.slice(index + 1);
        expect(ibanSchema.safeParse(changed).success).toBe(false);
      }),
    );
  });

  it("does not repeat the number in its error", () => {
    const result = ibanSchema.safeParse("GE58XX0000000000001234");

    expect(JSON.stringify(result.error?.issues)).not.toContain("1234");
  });
});

describe("formatIban", () => {
  it("writes groups of four, which can be read back", () => {
    expect(formatIban(IBAN)).toBe("GE57 XX00 0000 0000 0012 34");
    expect(ibanSchema.parse(formatIban(IBAN))).toBe(IBAN);
  });
});
