import { z } from "zod";
import { signedTetriCodec, tetriCodec } from "./money.js";
import { pageSchema } from "./pagination.js";
import { referenceCodeSchema } from "./pledge.js";

/** What each type means: §7.1 of the technical design. */
export const ledgerTypeSchema = z.enum([
  "DONATION_CONFIRMED",
  "CARRYOVER_OUT",
  "CARRYOVER_IN",
  "DISBURSEMENT",
  "TAX_WITHHELD",
  "FEE",
  "REFUND",
  "CORRECTION",
]);
export type LedgerType = z.infer<typeof ledgerTypeSchema>;

export const fundOriginSchema = z.enum(["NEW", "CARRIED"]);

export const CORRECTION_REASON_MAX_LENGTH = 1000;

/** What the operator enters. The idempotency key travels in a header. */
export const correctLedgerEntrySchema = z.object({
  /** What is added to the entry. A negative amount takes away from a donation. */
  amountTetri: signedTetriCodec,
  /** What the entry was worth, with its corrections, when the operator decided. */
  correctedTetri: tetriCodec,
  reason: z.string().trim().min(1).max(CORRECTION_REASON_MAX_LENGTH),
});
export type CorrectLedgerEntry = z.output<typeof correctLedgerEntrySchema>;

/** What was written. A repeated request gets the same. */
export const ledgerCorrectedResponseSchema = z.object({
  id: z.string(),
  /** The entry that was corrected. */
  relatedEntryId: z.string(),
  amountTetri: tetriCodec,
});

/** An entry of a round as the operator sees it, without the email of the donor. */
export const ledgerEntryListItemSchema = z.object({
  id: z.string(),
  type: ledgerTypeSchema,
  origin: fundOriginSchema,
  /** As it was written. It never changes. */
  amountTetri: tetriCodec,
  /** Together with its corrections. */
  correctedTetri: tetriCodec,
  occurredAt: z.iso.datetime(),
  recordedAt: z.iso.datetime(),
  note: z.string().nullable(),
  /** The other half of a carryover, or the entry that a correction corrects. */
  relatedEntryId: z.string().nullable(),
  /** The code of the pledge. A correction has the code of the entry that it corrects. */
  referenceCode: referenceCodeSchema.nullable(),
});

export const ledgerEntryPageSchema = pageSchema(ledgerEntryListItemSchema);

/** The error code when an operation would take more than the round has of one fund origin. */
export const LEDGER_NEGATIVE_BALANCE = "LEDGER_NEGATIVE_BALANCE";

/** The error code when the round is closed, so nothing in its ledger changes (§8.3). */
export const ROUND_CLOSED = "ROUND_CLOSED";

/** The error code when the entry is itself a correction. A new one goes to the original. */
export const LEDGER_ENTRY_IS_CORRECTION = "LEDGER_ENTRY_IS_CORRECTION";

/** The error code when corrections have already taken back the whole entry. */
export const LEDGER_ENTRY_REVERSED = "LEDGER_ENTRY_REVERSED";

/** The error code when the entry is no longer worth what the operator saw. */
export const LEDGER_ENTRY_CHANGED = "LEDGER_ENTRY_CHANGED";

/** The error code when income would become an expense, or the other way round. */
export const CORRECTION_CHANGES_SIGN = "CORRECTION_CHANGES_SIGN";

/** Why an entry takes no correction at all (§7.4), or `null` when it takes one. */
export function correctionRefusal({
  type,
  correctedTetri,
}: {
  type: LedgerType;
  /** The entry together with its corrections. */
  correctedTetri: bigint;
}): typeof LEDGER_ENTRY_IS_CORRECTION | typeof LEDGER_ENTRY_REVERSED | null {
  if (type === "CORRECTION") return LEDGER_ENTRY_IS_CORRECTION;
  return correctedTetri === 0n ? LEDGER_ENTRY_REVERSED : null;
}
