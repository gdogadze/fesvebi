import type { Prisma } from "../../generated/prisma/client";

/** The confirmation that counts now. A pledge has at most one that is not reversed. */
export const CONFIRMATION = {
  bankConfirmations: { where: { reversedAt: null } },
} satisfies Prisma.PledgeInclude;

/** `received` comes from the ledger, because the row does not have the corrections (§7.4). */
export function describeConfirmation(
  { id, bankConfirmations }: Prisma.PledgeGetPayload<{ include: typeof CONFIRMATION }>,
  received: ReadonlyMap<string, bigint>,
) {
  const [confirmation] = bankConfirmations;
  const receivedTetri = received.get(id);
  if (!confirmation || receivedTetri === undefined) return null;
  const { bankDate, bankTransactionRef } = confirmation;
  return { receivedTetri, bankDate, bankTransactionRef };
}
