import { z } from "zod";

/** What the representative of a school sends to join the platform. */
export const schoolApplicationSchema = z.object({
  schoolName: z.string().trim().min(1).max(200),
  /** The identification code of the school in the public registry. */
  registryCode: z
    .string()
    .trim()
    .regex(/^\d{9}$/),
  municipalityId: z.string().min(1),
  contactName: z.string().trim().min(1).max(100),
  /** The invitation to the school panel goes here. */
  contactEmail: z.email().max(254),
  contactPhone: z
    .string()
    .trim()
    .regex(/^\+?[\d ()-]{6,30}$/)
    .optional(),
  /** A completed upload with the purpose `AUTHORIZATION_LETTER`. */
  authorizationLetterFileId: z.uuid(),
});

export const applicationStatusSchema = z.enum(["SUBMITTED", "APPROVED", "REJECTED"]);

/** The answer to a sent application. It repeats none of the contact details. */
export const submittedApplicationSchema = z.object({
  id: z.string(),
  status: applicationStatusSchema,
});

/** The error code when the letter is missing, is not a letter or belongs to another application. */
export const AUTHORIZATION_LETTER_UNUSABLE = "AUTHORIZATION_LETTER_UNUSABLE";
