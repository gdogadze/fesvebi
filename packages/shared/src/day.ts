import { z } from "zod";

/** Georgia has had no summer time since 2005, so the offset of `Asia/Tbilisi` never changes. */
const TBILISI_OFFSET = "+04:00";
const TBILISI_OFFSET_MS = 4 * 60 * 60 * 1000;

/**
 * Also refuses a half-typed year, such as `0202`. Not with a second pattern: the API client would
 * lose the type of the field.
 */
const daySchema = z.iso.date().refine((day) => day.startsWith("2"));

function dayOf(moment: Date): string {
  return new Date(moment.getTime() + TBILISI_OFFSET_MS).toISOString().slice(0, 10);
}

/** A day in JSON, `"2027-01-15"`, and in code the moment when it starts in Tbilisi. */
export const firstDayCodec = z.codec(daySchema, z.date(), {
  decode: (day) => new Date(`${day}T00:00:00.000${TBILISI_OFFSET}`),
  encode: dayOf,
});

/** A deadline in JSON, `"2027-01-15"`, and in code its last moment: the day itself is included. */
export const lastDayCodec = z.codec(daySchema, z.date(), {
  decode: (day) => new Date(`${day}T23:59:59.999${TBILISI_OFFSET}`),
  encode: dayOf,
});

/** The first moment of the day in Tbilisi to which `moment` belongs. */
export function startOfDay(moment: Date): Date {
  return firstDayCodec.decode(dayOf(moment));
}
