import { z } from "zod";
import { publicRoundListItemSchema } from "./rounds/public-round.js";
import { schoolListItemSchema } from "./school-search.js";

/** The page of a school. Everyone sees it, so it holds public data only. */
export const publicSchoolSchema = schoolListItemSchema.extend({
  address: z.string().nullable(),
  description: z.string().nullable(),
  suspended: z.boolean(),
  /** The public rounds, the newest first. */
  rounds: z.array(publicRoundListItemSchema),
});
export type PublicSchool = z.infer<typeof publicSchoolSchema>;

/** The error code when no school has the slug, nor ever had it. */
export const SCHOOL_NOT_FOUND = "SCHOOL_NOT_FOUND";
