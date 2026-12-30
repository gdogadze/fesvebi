import type { Member, Prisma } from "../../src/generated/prisma/client";

let sequence = 0;

/** Makes a user a member of a school's organization. */
export function createMember(
  prisma: Prisma.TransactionClient,
  data: Pick<Member, "organizationId" | "userId" | "role">,
): Promise<Member> {
  sequence += 1;
  return prisma.member.create({
    data: { id: `test-member-${sequence}`, createdAt: new Date(), ...data },
  });
}
