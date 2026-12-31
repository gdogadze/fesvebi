import { z } from "zod";
import { tetriCodec } from "../money.js";
import { recipientEntityDetailSchema } from "../recipient.js";
import { schoolRoundSchema } from "./terms.js";

/** Who receives or pays out the money. The bank details are shown only after a pledge (§9.3). */
const publicRecipientSchema = recipientEntityDetailSchema.pick({ legalName: true, type: true });

/**
 * The page of a round. Everyone sees it, so it holds public data only. A round that was cancelled
 * as a draft can lack any of its terms.
 */
export const publicRoundSchema = schoolRoundSchema
  .pick({
    id: true,
    number: true,
    status: true,
    statusReason: true,
    goalTetri: true,
    minScholarshipNetTetri: true,
    selectionCriteria: true,
    eligibleGroup: true,
    allocationRule: true,
    taxNote: true,
    refundPolicy: true,
    feePolicy: true,
    fundraisingStartsAt: true,
    fundraisingEndsAt: true,
    disbursementDeadline: true,
    carryoverDeadline: true,
  })
  .extend({
    /** What the donors gave, only from the ledger. Pledges that wait are not in it. */
    confirmedTetri: tetriCodec,
    program: z.object({ title: z.string(), description: z.string() }),
    school: z.object({ name: z.string(), slug: z.string(), suspended: z.boolean() }),
    recipient: publicRecipientSchema.nullable(),
    disburser: publicRecipientSchema.nullable(),
    /** Whether the operator has verified the present bank details of the recipient. */
    recipientVerified: z.boolean(),
    /** A hint for the page. The final check is made when a pledge is created. */
    pledgeAllowed: z.boolean(),
    /** The first pledge has frozen the terms. */
    termsLocked: z.boolean(),
  });
export type PublicRound = z.infer<typeof publicRoundSchema>;

/** A round in the list on the page of its school. */
export const publicRoundListItemSchema = publicRoundSchema
  .pick({
    id: true,
    number: true,
    status: true,
    goalTetri: true,
    confirmedTetri: true,
    fundraisingStartsAt: true,
    fundraisingEndsAt: true,
  })
  .extend({ program: z.object({ title: z.string() }) });
export type PublicRoundListItem = z.infer<typeof publicRoundListItemSchema>;

/** The error code when there is no such round, or it is not public yet. */
export const ROUND_NOT_FOUND = "ROUND_NOT_FOUND";
