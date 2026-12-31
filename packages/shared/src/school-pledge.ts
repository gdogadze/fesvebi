import { z } from "zod";
import { firstDayCodec } from "./day.js";
import { positiveTetriCodec, tetriCodec } from "./money.js";
import { pageQuerySchema, pageSchema } from "./pagination.js";
import { pledgeCreatedResponseSchema, pledgeStatusSchema } from "./pledge.js";

export const BANK_TRANSACTION_REF_MAX_LENGTH = 100;

/** What the accountant copies from the bank statement. The idempotency key travels in a header. */
export const confirmDonationSchema = z.object({
  /** What really came. It can differ from the pledge. */
  receivedTetri: positiveTetriCodec,
  /** A statement has no time, so it is the start of the day. The day cannot be in the future. */
  bankDate: firstDayCodec.refine((day) => day.getTime() <= Date.now()),
  bankTransactionRef: z.string().trim().min(1).max(BANK_TRANSACTION_REF_MAX_LENGTH),
});
export type ConfirmDonation = z.output<typeof confirmDonationSchema>;

/** What was written. A repeated request gets the same, whatever was corrected in between. */
export const donationConfirmedResponseSchema = z.object({
  pledgeId: z.string(),
  receivedTetri: tetriCodec,
  bankDate: firstDayCodec,
});

/** Without a status and a code the list has the pledges that wait for a confirmation. */
export const schoolPledgeQuerySchema = pageQuerySchema.extend({
  status: pledgeStatusSchema.optional(),
  /** A code or a part of it. Alone it searches in all statuses, also in `EXPIRED`. */
  code: z.string().trim().toUpperCase().max(20).optional(),
});

/** A pledge as the accountant of the school sees it. Nobody else gets the email of the donor. */
export const schoolPledgeListItemSchema = pledgeCreatedResponseSchema
  .pick({ referenceCode: true, amountTetri: true, expiresAt: true })
  .extend({
    id: z.string(),
    status: pledgeStatusSchema,
    donorEmail: z.string(),
    createdAt: z.iso.datetime(),
    /** `null` until the transfer is confirmed. */
    confirmation: z
      .object({
        /** From the ledger, with its corrections. */
        receivedTetri: tetriCodec,
        bankDate: firstDayCodec,
        bankTransactionRef: z.string(),
      })
      .nullable(),
  });

export const schoolPledgePageSchema = pageSchema(schoolPledgeListItemSchema);

/** The error code when the status of the round does not allow a confirmation (§8.3). */
export const ROUND_NOT_ACCEPTING_CONFIRMATIONS = "ROUND_NOT_ACCEPTING_CONFIRMATIONS";

/** The error code when the pledge is already confirmed or cancelled. */
export const PLEDGE_NOT_CONFIRMABLE = "PLEDGE_NOT_CONFIRMABLE";

/** The error codes of a transfer that came too late (§7.4). The operator handles it by hand. */
export const BANK_DATE_AFTER_FUNDRAISING_END = "BANK_DATE_AFTER_FUNDRAISING_END";
export const BANK_DATE_AFTER_PLEDGE_EXPIRY = "BANK_DATE_AFTER_PLEDGE_EXPIRY";

/** The error code when another pledge was confirmed with the same transfer. */
export const BANK_TRANSACTION_ALREADY_CONFIRMED = "BANK_TRANSACTION_ALREADY_CONFIRMED";
