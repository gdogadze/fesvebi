import { z } from "zod";
import { municipalitySchema } from "./municipality.js";
import { pageQuerySchema, pageSchema } from "./pagination.js";
import { schoolStatusSchema } from "./school.js";
import { schoolApplicationSchema } from "./school-application.js";
import { schoolInvitationSchema, schoolMembersSchema } from "./school-members.js";

export const operatorSchoolListQuerySchema = pageQuerySchema.extend({
  status: schoolStatusSchema.optional(),
});

/** A school in the operator's list. */
export const operatorSchoolSummarySchema = z.object({
  id: z.string(),
  status: schoolStatusSchema,
  name: z.string(),
  municipality: municipalitySchema,
  createdAt: z.iso.datetime(),
});

export const operatorSchoolPageSchema = pageSchema(operatorSchoolSummarySchema);

export const operatorSchoolDetailSchema = operatorSchoolSummarySchema.extend({
  slug: z.string(),
  registryCode: z.string(),
  ...schoolMembersSchema.shape,
});

const { schoolName, registryCode, municipalityId } = schoolApplicationSchema.shape;

/**
 * What the operator corrects: the data that was checked with the authorization letter. Only the
 * sent fields change. The admin of the school changes the rest, see `schoolProfileUpdateSchema`.
 */
export const operatorSchoolUpdateSchema = z
  .object({ name: schoolName, registryCode, municipalityId })
  .partial();

/** No role: the operator invites only admins. */
export const operatorInvitationSchema = schoolInvitationSchema.pick({ email: true });
