import { z } from "zod";

/** What each status means and who changes it: §8 of the technical design. */
export const roundStatusSchema = z.enum([
  "DRAFT",
  "IN_REVIEW",
  "READY",
  "FUNDRAISING",
  "DISBURSING",
  "CLOSED",
  "SUSPENDED",
  "CANCELLED",
]);
export type RoundStatus = z.infer<typeof roundStatusSchema>;
