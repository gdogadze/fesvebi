import { z } from "zod";

const GEORGIAN_IBAN = /^GE\d{2}[A-Z]{2}\d{16}$/;

/** ISO 13616: the first four characters move to the end, letters become numbers from 10 to 35. */
function hasValidChecksum(iban: string): boolean {
  const digits = (iban.slice(4) + iban.slice(0, 4)).replaceAll(/[A-Z]/g, (letter) =>
    String(letter.charCodeAt(0) - 55),
  );
  return /^\d+$/.test(digits) && BigInt(digits) % 97n === 1n;
}

/** A Georgian account number. People write it with spaces, and it is stored without them. */
export const ibanSchema = z
  .string()
  .overwrite((value) => value.replaceAll(/[\s-]/g, "").toUpperCase())
  .regex(GEORGIAN_IBAN)
  .refine(hasValidChecksum);

/** Groups of four characters, as banks print it. Much easier to compare by eye. */
export function formatIban(iban: string): string {
  return iban.replaceAll(/.{4}(?=.)/g, "$& ");
}
