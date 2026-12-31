import { describe, expect, it } from "vitest";
import { type FinancialOperation, isOperationAllowed } from "./financial-operations.js";
import { type RoundStatus, roundStatusSchema } from "./status.js";

/** §8.3 of the technical design, written out again: the test must not read the table it checks. */
const ALLOWED: Record<FinancialOperation, RoundStatus[]> = {
  createPledge: ["FUNDRAISING"],
  requestTransfer: ["FUNDRAISING", "DISBURSING"],
  confirmDonation: ["FUNDRAISING", "DISBURSING", "SUSPENDED", "CANCELLED"],
  disburse: ["DISBURSING"],
  carryOverOut: ["DISBURSING", "CANCELLED"],
  refund: ["DISBURSING", "CANCELLED"],
  feeOrCorrection: roundStatusSchema.options.filter((status) => status !== "CLOSED"),
};

describe.each(Object.entries(ALLOWED) as [FinancialOperation, RoundStatus[]][])(
  "%s",
  (operation, allowed) => {
    it.each(roundStatusSchema.options)("in %s", (status) => {
      expect(isOperationAllowed(operation, status)).toBe(allowed.includes(status));
    });
  },
);
