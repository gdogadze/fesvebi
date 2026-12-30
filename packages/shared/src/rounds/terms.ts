import { z } from "zod";
import { firstDayCodec, lastDayCodec } from "../day.js";
import { tetriCodec } from "../money.js";
import { roundStatusSchema } from "./status.js";

/** The largest number that a `BIGINT` column holds. */
const MAX_TETRI = 2n ** 63n - 1n;

const amount = tetriCodec.check(z.gt(0n, { abort: true }), z.lte(MAX_TETRI));
const shortText = z.string().trim().min(1).max(500);
const longText = z.string().trim().min(1).max(2000);

const terms = z.object({
  goalTetri: amount,
  /** The least that one student receives in hand. */
  minScholarshipNetTetri: amount,
  selectionCriteria: longText,
  eligibleGroup: shortText,
  allocationRule: shortText,
  taxNote: longText,
  refundPolicy: longText,
  feePolicy: longText,
  fundraisingStartsAt: firstDayCodec,
  fundraisingEndsAt: lastDayCodec,
  disbursementDeadline: lastDayCodec,
  carryoverDeadline: lastDayCodec,
  /** Bank details of the same school: who receives the money and who pays it out. */
  recipientId: z.string().min(1),
  disburserId: z.string().min(1),
  /** The earlier round of the program whose remaining money moves to this one. */
  previousRoundId: z.string().min(1).nullish(),
});

const { shape } = terms;

/** `null` empties a term. */
const draft = z
  .object({
    goalTetri: shape.goalTetri.nullable(),
    minScholarshipNetTetri: shape.minScholarshipNetTetri.nullable(),
    selectionCriteria: shape.selectionCriteria.nullable(),
    eligibleGroup: shape.eligibleGroup.nullable(),
    allocationRule: shape.allocationRule.nullable(),
    taxNote: shape.taxNote.nullable(),
    refundPolicy: shape.refundPolicy.nullable(),
    feePolicy: shape.feePolicy.nullable(),
    fundraisingStartsAt: shape.fundraisingStartsAt.nullable(),
    fundraisingEndsAt: shape.fundraisingEndsAt.nullable(),
    disbursementDeadline: shape.disbursementDeadline.nullable(),
    carryoverDeadline: shape.carryoverDeadline.nullable(),
    recipientId: shape.recipientId.nullable(),
    disburserId: shape.disburserId.nullable(),
    previousRoundId: shape.previousRoundId,
  })
  .partial();

type RoundDraft = z.output<typeof draft>;

/** In the order in which they have to follow each other. */
const DATES = [
  "fundraisingStartsAt",
  "fundraisingEndsAt",
  "disbursementDeadline",
  "carryoverDeadline",
] as const;

/**
 * The rules between the terms (§9.2). In a draft they hold for the terms that are filled in. Their
 * errors have the code `custom`, unlike those of a single wrong value.
 */
function checkTogether(round: RoundDraft, context: z.RefinementCtx): void {
  const { goalTetri, minScholarshipNetTetri } = round;
  if (goalTetri && minScholarshipNetTetri && minScholarshipNetTetri > goalTetri) {
    context.addIssue({
      code: "custom",
      path: ["minScholarshipNetTetri"],
      message: "Must not be more than the goal",
    });
  }
  DATES.forEach((name, index) => {
    const earlierName = DATES[index - 1];
    const earlier = earlierName && round[earlierName];
    const date = round[name];
    if (earlier && date && date <= earlier) {
      context.addIssue({ code: "custom", path: [name], message: `Must be after ${earlierName}` });
    }
  });
}

/** Complete terms, as a round needs them to leave `DRAFT`. */
export const roundTermsSchema = terms.superRefine(checkTogether);

/** The terms of a draft, which can be saved half-filled. In an update only the sent ones change. */
export const roundDraftSchema = draft.superRefine(checkTogether);

/** A round as the members of its school see it. */
export const schoolRoundSchema = draft.required().extend({
  id: z.string(),
  number: z.int(),
  status: roundStatusSchema,
  statusBeforeSuspend: roundStatusSchema.nullable(),
  /** Why the round was suspended or cancelled. Public. */
  statusReason: z.string().nullable(),
  /** The operator's latest note, from when the round was returned to `DRAFT`. */
  reviewNote: z.string().nullable(),
});

/** The error code when a pledge has frozen the terms. */
export const ROUND_TERMS_LOCKED = "ROUND_TERMS_LOCKED";

/** The error code when the round is no longer a draft. */
export const ROUND_NOT_EDITABLE = "ROUND_NOT_EDITABLE";

/** The error code when a round is added before the program of the school. */
export const PROGRAM_NOT_FOUND = "PROGRAM_NOT_FOUND";

/** The error code when the school has no such bank details. */
export const RECIPIENT_NOT_FOUND = "RECIPIENT_NOT_FOUND";

/** The error code when the previous round is not an earlier one of the same program. */
export const PREVIOUS_ROUND_INVALID = "PREVIOUS_ROUND_INVALID";

/** The error code when another round already follows the previous one. */
export const PREVIOUS_ROUND_TAKEN = "PREVIOUS_ROUND_TAKEN";
