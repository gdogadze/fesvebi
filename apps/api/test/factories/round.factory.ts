import type { Prisma, Round } from "../../src/generated/prisma/client";

/** Creates an empty draft. */
export function createRound(
  prisma: Prisma.TransactionClient,
  { programId, number = 1, ...overrides }: Pick<Round, "programId"> & Partial<Round>,
): Promise<Round> {
  return prisma.round.create({ data: { programId, number, ...overrides } });
}
