import { z } from "zod";
import { municipalitySchema } from "./municipality.js";
import { pageSchema } from "./pagination.js";

/** A school that a visitor would like to fund. It only shows interest: no money is involved. */
export const schoolSuggestionSchema = z.object({
  schoolName: z.string().trim().min(1).max(200),
  municipalityId: z.string().min(1).optional(),
  message: z.string().trim().min(1).max(1000).optional(),
  suggesterEmail: z.email().max(254).optional(),
});

/** A suggestion in the operator's list, with everything that the visitor sent. */
export const receivedSuggestionSchema = z.object({
  id: z.string(),
  schoolName: z.string(),
  municipality: municipalitySchema.nullable(),
  message: z.string().nullable(),
  suggesterEmail: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const suggestionPageSchema = pageSchema(receivedSuggestionSchema);
