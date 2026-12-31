import type { RoundStatus } from "./status.js";

/**
 * The statuses in which money may move: §8.3 of the technical design. Dates, balances and the
 * status of the school are checked where the operation runs.
 */
export const financialOperations = {
  createPledge: ["FUNDRAISING"],
  /** Asking a donor for the transfer. Closing the fundraising early does not end its pledges. */
  requestTransfer: ["FUNDRAISING", "DISBURSING"],
  confirmDonation: ["FUNDRAISING", "DISBURSING", "SUSPENDED", "CANCELLED"],
  disburse: ["DISBURSING"],
  carryOverOut: ["DISBURSING", "CANCELLED"],
  refund: ["DISBURSING", "CANCELLED"],
  feeOrCorrection: [
    "DRAFT",
    "IN_REVIEW",
    "READY",
    "FUNDRAISING",
    "DISBURSING",
    "SUSPENDED",
    "CANCELLED",
  ],
} as const satisfies Record<string, readonly RoundStatus[]>;

export type FinancialOperation = keyof typeof financialOperations;

export function isOperationAllowed(operation: FinancialOperation, status: RoundStatus): boolean {
  const allowed: readonly RoundStatus[] = financialOperations[operation];
  return allowed.includes(status);
}
