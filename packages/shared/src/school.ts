import { z } from "zod";
import { schoolSlugSchema } from "./school-slug.js";

export const schoolStatusSchema = z.enum(["ACTIVE", "SUSPENDED"]);
export type SchoolStatus = z.infer<typeof schoolStatusSchema>;

/** `null` removes the text. */
const publicText = (maxLength: number) => z.string().trim().min(1).max(maxLength).nullable();

/**
 * What the admin of a school changes on its own. Only the sent fields change. The name, the
 * registry code and the municipality were checked with the authorization letter, so only the
 * operator corrects them.
 */
export const schoolProfileUpdateSchema = z
  .object({
    slug: schoolSlugSchema,
    address: publicText(200),
    description: publicText(2000),
    /** A completed upload of this school with the purpose `SCHOOL_LOGO`. */
    logoFileId: z.uuid(),
  })
  .partial();

export const schoolProfileSchema = z.object({
  name: z.string(),
  slug: z.string(),
  address: z.string().nullable(),
  description: z.string().nullable(),
  logoUrl: z.url().nullable(),
  status: schoolStatusSchema,
});

/** The error code when another school has the registry code. */
export const SCHOOL_ALREADY_EXISTS = "SCHOOL_ALREADY_EXISTS";

/** The error code when a member changes something in a school that the operator has suspended. */
export const SCHOOL_SUSPENDED = "SCHOOL_SUSPENDED";

/** The error code when another school has the slug, or once had it. */
export const SCHOOL_SLUG_TAKEN = "SCHOOL_SLUG_TAKEN";

/** The error code when the logo is missing, is not a logo or belongs to another school. */
export const SCHOOL_LOGO_UNUSABLE = "SCHOOL_LOGO_UNUSABLE";
