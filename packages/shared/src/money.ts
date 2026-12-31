import { z } from "zod";

/** Every amount is a `bigint` number of tetri. */
const TETRI_PER_GEL = 100n;

// "1000", "1000.5", "1000,50" or "1 000,50". A comma is always the decimal separator, so
// "1,000" is rejected instead of being guessed to mean either one or one thousand.
// Only spaces group digits: a tab or line break means several pasted values.
const GROUPING_SPACE = /[ \u00a0\u202f]/g;
const GEL_INPUT = /^(\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,](\d{1,2}))?$/;

export class InvalidGelAmountError extends Error {
  constructor() {
    super("Not a valid GEL amount");
    this.name = "InvalidGelAmountError";
  }
}

/** Exact decimal text without grouping or currency, e.g. `50050n` → `"500.50"`. */
export function tetriToGel(tetri: bigint): string {
  const absolute = tetri < 0n ? -tetri : tetri;
  const fraction = (absolute % TETRI_PER_GEL).toString().padStart(2, "0");
  const sign = tetri < 0n ? "-" : "";
  return `${sign}${absolute / TETRI_PER_GEL}.${fraction}`;
}

/**
 * Amount for display in Georgian, e.g. `50050n` → `"500,50 ₾"`, with non-breaking spaces.
 * Follows the Georgian rules by hand because Chrome has no `ka` number data: there
 * `Intl.NumberFormat("ka-GE")` silently formats in the browser's own language.
 */
export function formatGel(tetri: bigint): string {
  const [whole = "", fraction = ""] = tetriToGel(tetri).split(".");
  // Georgian groups digits only from five digits up: "1234" but "12 345".
  const grouped = /\d{5}/.test(whole) ? whole.replace(/\B(?=(?:\d{3})+$)/g, "\u00a0") : whole;
  return `${grouped},${fraction}\u00a0₾`;
}

/** Reads an amount typed by a person. Throws `InvalidGelAmountError` when it is not one. */
export function parseGelToTetri(input: string): bigint {
  const match = GEL_INPUT.exec(input.trim());
  if (!match) throw new InvalidGelAmountError();
  const [, whole = "", fraction = ""] = match;
  return (
    BigInt(whole.replace(GROUPING_SPACE, "")) * TETRI_PER_GEL + BigInt(fraction.padEnd(2, "0"))
  );
}

/** The same for an amount that may be negative. Without a minus it is positive. */
export function parseSignedGelToTetri(input: string): bigint {
  const text = input.trim();
  // Some keyboards write the real minus sign.
  const isNegative = /^[-\u2212]/.test(text);
  const tetri = parseGelToTetri(isNegative ? text.slice(1) : text);
  return isNegative ? -tetri : tetri;
}

/** Money in JSON: the string `"50000"` on the wire, `50000n` in code. */
export const tetriCodec = z.codec(z.string().regex(/^(0|-?[1-9]\d*)$/), z.bigint(), {
  decode: (text) => BigInt(text),
  encode: (tetri) => tetri.toString(),
});

/** The largest number that a `BIGINT` column holds. */
const MAX_TETRI = 2n ** 63n - 1n;

/** An amount that a person enters: more than nothing, and it fits in the database. */
export const positiveTetriCodec = tetriCodec.check(z.gt(0n, { abort: true }), z.lte(MAX_TETRI));

/** A change of an amount: more or less, but not nothing. */
export const signedTetriCodec = tetriCodec.check(
  z.gte(-MAX_TETRI, { abort: true }),
  z.lte(MAX_TETRI, { abort: true }),
  z.refine((tetri) => tetri !== 0n),
);
