import { z } from "zod";

/** Every amount is a `bigint` number of tetri. */
const TETRI_PER_GEL = 100n;

const gelFormat = new Intl.NumberFormat("ka-GE", { style: "currency", currency: "GEL" });

// "1000", "1000.5", "1000,50" or "1 000,50". A comma is always the decimal separator, so
// "1,000" is rejected instead of being guessed to mean either one or one thousand.
const GEL_INPUT = /^(\d+|\d{1,3}(?:\s\d{3})+)(?:[.,](\d{1,2}))?$/;

export class InvalidGelAmountError extends Error {
  constructor() {
    super("Not a valid GEL amount");
    this.name = "InvalidGelAmountError";
  }
}

/** Exact decimal text without grouping or currency, e.g. `50050n` → `"500.50"`. */
export function tetriToGel(tetri: bigint): `${number}` {
  const absolute = tetri < 0n ? -tetri : tetri;
  const fraction = (absolute % TETRI_PER_GEL).toString().padStart(2, "0");
  const sign = tetri < 0n ? "-" : "";
  return `${sign}${absolute / TETRI_PER_GEL}.${fraction}` as `${number}`;
}

/** Amount for display in Georgian, e.g. `50050n` → `"500,50 ₾"`. */
export function formatGel(tetri: bigint): string {
  // A decimal string, unlike a number, is formatted without losing precision.
  return gelFormat.format(tetriToGel(tetri));
}

/** Reads an amount typed by a person. Throws `InvalidGelAmountError` when it is not one. */
export function parseGelToTetri(input: string): bigint {
  const match = GEL_INPUT.exec(input.trim());
  if (!match) throw new InvalidGelAmountError();
  const [, whole = "", fraction = ""] = match;
  return BigInt(whole.replace(/\s/g, "")) * TETRI_PER_GEL + BigInt(fraction.padEnd(2, "0"));
}

/** Money in JSON: the string `"50000"` on the wire, `50000n` in code. */
export const tetriCodec = z.codec(z.string().regex(/^(0|-?[1-9]\d*)$/), z.bigint(), {
  decode: (text) => BigInt(text),
  encode: (tetri) => tetri.toString(),
});
