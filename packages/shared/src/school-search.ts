import { z } from "zod";
import { municipalitySchema } from "./municipality.js";
import { pageQuerySchema, pageSchema } from "./pagination.js";

export const MAX_SCHOOL_SEARCH_LENGTH = 200;

/** An empty value filters nothing, because a form without JavaScript sends its empty fields too. */
export const schoolSearchQuerySchema = pageQuerySchema.extend({
  /** A part of the name. It can be misspelt. */
  q: z.string().trim().max(MAX_SCHOOL_SEARCH_LENGTH).optional(),
  municipalityId: z.string().optional(),
});

/** A school in a public list. Everyone sees it, so it holds public data only. */
export const schoolListItemSchema = z.object({
  slug: z.string(),
  name: z.string(),
  municipality: municipalitySchema.pick({ nameKa: true }),
  logoUrl: z.url().nullable(),
});
export type SchoolListItem = z.infer<typeof schoolListItemSchema>;

export const schoolPageSchema = pageSchema(schoolListItemSchema);
