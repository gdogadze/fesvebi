import type { Prisma } from "../generated/prisma/client";

/**
 * Makes every other change of who belongs to a school wait until this transaction ends. The rules
 * about members look at several rows, so two changes at once could each pass alone and break them
 * together. An accepted invitation waits too: inserting a member needs a lock on the organization
 * that `FOR UPDATE` excludes.
 */
export async function lockMembership(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "organization" WHERE "id" = ${organizationId} FOR UPDATE`;
}
