import { z } from "zod";
import { schoolRoleSchema } from "./auth.js";

/** The token goes in the query, because the paths of requests are logged. */
export const invitationQuerySchema = z.object({ token: z.string().min(1) });

/** What the invited person sees before accepting. */
export const invitationSchema = z.object({
  schoolName: z.string(),
  role: schoolRoleSchema,
});

/** The error codes of an invitation that this user cannot accept. A cancelled one is not found. */
export const INVITATION_NOT_FOUND = "INVITATION_NOT_FOUND";
export const INVITATION_EMAIL_MISMATCH = "INVITATION_EMAIL_MISMATCH";
export const INVITATION_ALREADY_ACCEPTED = "INVITATION_ALREADY_ACCEPTED";
export const INVITATION_EXPIRED = "INVITATION_EXPIRED";
