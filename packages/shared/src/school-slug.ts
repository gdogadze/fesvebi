import { z } from "zod";

const MIN_LENGTH = 3;
const MAX_LENGTH = 60;
/** Room for the number that `firstFreeSlug` adds: `-2` … `-999`. */
const MAX_BASE_LENGTH = MAX_LENGTH - 4;
/** Used when the name leaves too little in Latin letters. */
const FALLBACK = "skola";
/** Pages of the web app that live under `/schools/`. */
const RESERVED = ["apply"];

/** A name for use in an address. */
export const slugSchema = z
  .string()
  .min(MIN_LENGTH)
  .max(MAX_LENGTH)
  .regex(/^[a-z\d]+(-[a-z\d]+)*$/);

/** The address of a school's public page: `/schools/<slug>`. */
export const schoolSlugSchema = slugSchema.refine((slug) => !RESERVED.includes(slug));

/** The national system of romanization, without apostrophes. */
const LATIN: Record<string, string> = {
  ა: "a",
  ბ: "b",
  გ: "g",
  დ: "d",
  ე: "e",
  ვ: "v",
  ზ: "z",
  თ: "t",
  ი: "i",
  კ: "k",
  ლ: "l",
  მ: "m",
  ნ: "n",
  ო: "o",
  პ: "p",
  ჟ: "zh",
  რ: "r",
  ს: "s",
  ტ: "t",
  უ: "u",
  ფ: "p",
  ქ: "k",
  ღ: "gh",
  ყ: "q",
  შ: "sh",
  ჩ: "ch",
  ც: "ts",
  ძ: "dz",
  წ: "ts",
  ჭ: "ch",
  ხ: "kh",
  ჯ: "j",
  ჰ: "h",
};

/** The slug that a Georgian name gives. That of a school may be taken: see `firstFreeSlug`. */
export function slugFromName(name: string): string {
  const slug = name
    // Turns `№` into `No` and splits accents from their letters.
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[ა-ჰ]/g, (letter) => LATIN[letter] ?? "")
    .replace(/[^a-z\d]+/g, "-")
    .replace(/^-/, "")
    .slice(0, MAX_BASE_LENGTH)
    .replace(/-$/, "");
  if (slug.length >= MIN_LENGTH) return slug;
  return slug ? `${FALLBACK}-${slug}` : FALLBACK;
}

/** `base`, or the first of `base-2`, `base-3` … that is not reserved and that no school has ever had. */
export function firstFreeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base) && !RESERVED.includes(base)) return base;
  let number = 2;
  while (taken.has(`${base}-${number}`)) number += 1;
  return `${base}-${number}`;
}
