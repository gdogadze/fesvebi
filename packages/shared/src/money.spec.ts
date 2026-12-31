import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  formatGel,
  InvalidGelAmountError,
  parseGelToTetri,
  parseSignedGelToTetri,
  tetriCodec,
  tetriToGel,
} from "./money.js";

// Beyond Number.MAX_SAFE_INTEGER, so a hidden conversion to `number` would be caught.
const anyTetri = fc.bigInt({ min: -(10n ** 24n), max: 10n ** 24n });
const positiveTetri = fc.bigInt({ min: 0n, max: 10n ** 24n });

describe("tetriToGel", () => {
  it.each([
    [0n, "0.00"],
    [5n, "0.05"],
    [50000n, "500.00"],
    [-5n, "-0.05"],
    [-12345n, "-123.45"],
  ])("%s → %s", (tetri, gel) => {
    expect(tetriToGel(tetri)).toBe(gel);
  });
});

describe("formatGel", () => {
  it.each([
    [0n, "0,00 ₾"],
    [5n, "0,05 ₾"],
    [50000n, "500,00 ₾"],
    [123456n, "1234,56 ₾"],
    [1234567n, "12 345,67 ₾"],
    [123456789n, "1 234 567,89 ₾"],
    [-12345n, "-123,45 ₾"],
    [900719925474099312345n, "9 007 199 254 740 993 123,45 ₾"],
  ])("%s → %s", (tetri, formatted) => {
    expect(formatGel(tetri)).toBe(formatted.replaceAll(" ", "\u00a0"));
  });

  it("matches the Georgian locale data where the runtime has it", () => {
    const intl = new Intl.NumberFormat("ka-GE", { style: "currency", currency: "GEL" });
    expect(intl.resolvedOptions().locale).toBe("ka-GE");
    for (const tetri of [0n, 5n, 99999n, 123456n, 1234567n, 123456789n, -12345n, -1234567n]) {
      expect(formatGel(tetri)).toBe(intl.format(tetriToGel(tetri) as `${number}`));
    }
  });
});

describe("parseGelToTetri", () => {
  it.each([
    ["500", 50000n],
    ["500.5", 50050n],
    ["500,50", 50050n],
    ["0.05", 5n],
    ["0", 0n],
    ["007", 700n],
    [" 1 000,50 ", 100050n],
    ["1\u00a0000", 100000n],
    ["90071992547409931.23", 9007199254740993123n],
  ])("reads %j", (input, tetri) => {
    expect(parseGelToTetri(input)).toBe(tetri);
  });

  it.each([
    ["empty", ""],
    ["blank", "  "],
    ["text", "abc"],
    ["negative", "-5"],
    ["explicit plus", "+5"],
    ["three decimals", "1.005"],
    ["ambiguous thousands comma", "1,000"],
    ["two separators", "1.000,50"],
    ["missing whole part", ".50"],
    ["missing decimals", "5."],
    ["exponent", "1e3"],
    ["hexadecimal", "0x10"],
    ["wrong grouping", "10 00"],
    ["incomplete last group", "1 000 5"],
    ["double space", "1  000"],
    ["tab between values", "500\t100"],
    ["line break between values", "500\n100"],
    ["currency sign", "5 ₾"],
    ["non-ASCII digits", "٥"],
  ])("rejects %s", (_name, input) => {
    expect(() => parseGelToTetri(input)).toThrow(InvalidGelAmountError);
  });
});

describe("parseSignedGelToTetri", () => {
  it.each([
    ["50,50", 5050n],
    ["-50,50", -5050n],
    ["\u221250", -5000n],
    [" - 1 000 ", -100000n],
    ["-0", 0n],
  ])("reads %j", (input, tetri) => {
    expect(parseSignedGelToTetri(input)).toBe(tetri);
  });

  it.each(["", "-", "--5", "5-", "+5", "-1,000", "(5)"])("rejects %j", (input) => {
    expect(() => parseSignedGelToTetri(input)).toThrow(InvalidGelAmountError);
  });
});

describe("tetriCodec", () => {
  it("writes money to JSON as a string and reads it back", () => {
    const json = JSON.stringify({ amount: tetriCodec.encode(50000n) });
    expect(json).toBe('{"amount":"50000"}');
    expect(tetriCodec.decode((JSON.parse(json) as { amount: string }).amount)).toBe(50000n);
  });

  it.each([50000, "500.00", "", " 5", "5\n", "+5", "05", "-0", "1e3", null])(
    "rejects %j",
    (value) => {
      expect(tetriCodec.safeParse(value).success).toBe(false);
    },
  );
});

describe("round trips are exact", () => {
  it("tetri → GEL text → tetri", async () => {
    await fc.assert(
      fc.property(positiveTetri, (tetri) => parseGelToTetri(tetriToGel(tetri)) === tetri),
    );
  });

  it("tetri → displayed amount → tetri", async () => {
    await fc.assert(
      fc.property(
        positiveTetri,
        (tetri) => parseGelToTetri(formatGel(tetri).replace("₾", "")) === tetri,
      ),
    );
  });

  it("tetri → JSON → tetri", async () => {
    await fc.assert(
      fc.property(anyTetri, (tetri) => tetriCodec.decode(tetriCodec.encode(tetri)) === tetri),
    );
  });
});
