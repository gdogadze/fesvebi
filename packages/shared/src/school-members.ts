import { z } from "zod";
import { schoolRoleSchema } from "./auth.js";

/** What the admin of a school sends to invite someone to it. */
export const schoolInvitationSchema = z.object({
  email: z.email().max(254),
  role: schoolRoleSchema,
});

export const schoolMemberSchema = z.object({
  id: z.string(),
  /** Empty when the member has not given one: signing in does not ask for it. */
  name: z.string(),
  email: z.string(),
  role: schoolRoleSchema,
  /** The signed-in user. */
  isSelf: z.boolean(),
});

/** An invitation that can still be accepted. */
export const pendingInvitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: schoolRoleSchema,
  expiresAt: z.iso.datetime(),
});

export const schoolMembersSchema = z.object({
  members: z.array(schoolMemberSchema),
  invitations: z.array(pendingInvitationSchema),
});

/** The error code when someone who is already a member is invited or accepts an invitation. */
export const SCHOOL_MEMBER_EXISTS = "SCHOOL_MEMBER_EXISTS";

/** The error code when the address already has an invitation to the school that can be accepted. */
export const INVITATION_ALREADY_PENDING = "INVITATION_ALREADY_PENDING";

/** The error code when the school would be left without an admin. */
export const LAST_SCHOOL_ADMIN = "LAST_SCHOOL_ADMIN";
