import { describe, expect, it } from "vitest";
import { correctionRefusal, correctLedgerEntrySchema } from "./ledger.js";

describe("correctLedgerEntrySchema", () => {
  const correction = { amountTetri: "-500", correctedTetri: "5000", reason: " TEST-REASON " };

  it("reads a signed amount and trims the reason", () => {
    expect(correctLedgerEntrySchema.parse(correction)).toEqual({
      amountTetri: -500n,
      correctedTetri: 5000n,
      reason: "TEST-REASON",
    });
    expect(correctLedgerEntrySchema.parse({ ...correction, amountTetri: "500" }).amountTetri).toBe(
      500n,
    );
  });

  it.each([
    { amountTetri: "0" },
    { amountTetri: -500 },
    { amountTetri: "-5.00" },
    { amountTetri: (2n ** 63n).toString() },
    { amountTetri: (-(2n ** 63n)).toString() },
    { correctedTetri: undefined },
    { reason: undefined },
    { reason: "  " },
    { reason: "x".repeat(1001) },
  ])("refuses %j", (change) => {
    expect(correctLedgerEntrySchema.safeParse({ ...correction, ...change }).success).toBe(false);
  });
});

it.each([
  ["DONATION_CONFIRMED", 1n, null],
  ["DISBURSEMENT", -1n, null],
  ["DONATION_CONFIRMED", 0n, "LEDGER_ENTRY_REVERSED"],
  ["CORRECTION", 1n, "LEDGER_ENTRY_IS_CORRECTION"],
] as const)("answers for %s of %s with %s", (type, correctedTetri, refusal) => {
  expect(correctionRefusal({ type, correctedTetri })).toBe(refusal);
});
