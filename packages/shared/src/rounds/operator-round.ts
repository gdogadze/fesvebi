import { z } from "zod";
import { pageQuerySchema, pageSchema } from "../pagination.js";
import { recipientEntityDetailSchema } from "../recipient.js";
import { roundStatusSchema } from "./status.js";
import { schoolRoundSchema } from "./terms.js";

/** Without a status the operator gets the rounds that wait for a decision. */
export const operatorRoundListQuerySchema = pageQuerySchema.extend({
  status: roundStatusSchema.default("IN_REVIEW"),
});

/** Without the account: the operator checks bank details in the detail of the school. */
const roundRecipientSchema = recipientEntityDetailSchema.pick({
  legalName: true,
  type: true,
  verifiedAt: true,
});

/** A round with everything that the operator needs to decide about it. */
export const operatorRoundSchema = schoolRoundSchema.extend({
  school: z.object({ name: z.string(), slug: z.string() }),
  program: z.object({ title: z.string() }),
  recipient: roundRecipientSchema.nullable(),
  disburser: roundRecipientSchema.nullable(),
  previousRoundNumber: z.int().nullable(),
});

export const operatorRoundPageSchema = pageSchema(operatorRoundSchema);
