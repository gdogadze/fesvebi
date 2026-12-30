import { z } from "zod";
import { municipalitySchema } from "./municipality.js";
import { pageQuerySchema, pageSchema } from "./pagination.js";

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
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

/** The answer to a sent or reviewed application. It repeats none of the contact details. */
export const applicationStateSchema = z.object({
  id: z.string(),
  status: applicationStatusSchema,
});

/** The error code when the letter is missing, is not a letter or belongs to another application. */
export const AUTHORIZATION_LETTER_UNUSABLE = "AUTHORIZATION_LETTER_UNUSABLE";

/** The error code when an application was approved or rejected before. */
export const APPLICATION_ALREADY_REVIEWED = "APPLICATION_ALREADY_REVIEWED";

export const applicationListQuerySchema = pageQuerySchema.extend({
  status: applicationStatusSchema.optional(),
});

/** An application in the operator's list. The contact details are only in the detail. */
export const applicationSummarySchema = z.object({
  id: z.string(),
  status: applicationStatusSchema,
  schoolName: z.string(),
  municipality: municipalitySchema,
  createdAt: z.iso.datetime(),
});

export const applicationPageSchema = pageSchema(applicationSummarySchema);

/** Everything the operator needs to decide. */
export const applicationDetailSchema = applicationSummarySchema.extend({
  registryCode: z.string(),
  contactName: z.string(),
  contactEmail: z.string(),
  contactPhone: z.string().nullable(),
  /** A signed link that works for 5 minutes. */
  letterUrl: z.url(),
  reviewNote: z.string().nullable(),
  reviewedAt: z.iso.datetime().nullable(),
});

/** The note is required: the contact receives it by email. */
export const rejectApplicationSchema = z.object({
  reviewNote: z.string().trim().min(1).max(1000),
});
