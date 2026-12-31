import type { BankConfirmation, Prisma } from "../../src/generated/prisma/client";

let sequence = 0;

/** Creates the confirmation of a transfer, without its entry in the ledger. */
export function createBankConfirmation(
  prisma: Prisma.TransactionClient,
  overrides: Pick<BankConfirmation, "pledgeId" | "roundId" | "recipientId" | "confirmedById"> &
    Partial<BankConfirmation>,
): Promise<BankConfirmation> {
  sequence += 1;
  return prisma.bankConfirmation.create({
    data: {
      receivedTetri: 5000n,
      bankDate: new Date("2026-10-19T20:00:00.000Z"),
      bankTransactionRef: `TEST-TX-FACTORY-${sequence}`,
      ...overrides,
    },
  });
}
