import { z } from "zod";
import { slugSchema } from "./school-slug.js";

/** The scholarship program of a school. Its rounds collect the money. */
export const programSchema = z.object({
  slug: slugSchema,
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(2000),
});

/** Only the sent fields change. */
export const programUpdateSchema = programSchema.partial();

export const programDetailSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
});

/** The error code when the school already has its one program. */
export const PROGRAM_ALREADY_EXISTS = "PROGRAM_ALREADY_EXISTS";
