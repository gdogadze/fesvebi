import { randomUUID } from "node:crypto";
import type { Pledge, Prisma } from "../../src/generated/prisma/client";

let sequence = 0;

/** Creates a pledge of an anonymous guest that waits for the transfer. */
export function createPledge(
  prisma: Prisma.TransactionClient,
  { roundId, ...overrides }: Pick<Pledge, "roundId"> & Partial<Pledge>,
): Promise<Pledge> {
  sequence += 1;
  return prisma.pledge.create({
    data: {
      roundId,
      referenceCode: `TEST-${sequence}`,
      amountTetri: 5000n,
      donorEmail: `donor-${sequence}@example.com`,
      statusToken: `test-status-token-hash-${sequence}`,
      idempotencyKey: randomUUID(),
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1_000),
      ...overrides,
    },
  });
}
