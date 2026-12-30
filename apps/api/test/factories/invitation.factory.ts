import type { Invitation, Prisma } from "../../src/generated/prisma/client";
import { createSchool } from "./school.factory";
import { createUser } from "./user.factory";

const INVITATION_MS = 48 * 60 * 60 * 1_000;

let sequence = 0;

/** Invites `email` to a school, by default to a new one and by an operator, as an approval does. */
export async function createInvitation(
  prisma: Prisma.TransactionClient,
  overrides: Pick<Invitation, "email"> & Partial<Invitation>,
): Promise<Invitation> {
  sequence += 1;
  const organizationId = overrides.organizationId ?? (await createSchool(prisma)).organizationId;
  const inviterId =
    overrides.inviterId ?? (await createUser(prisma, { platformRole: "OPERATOR" })).id;
  return prisma.invitation.create({
    data: {
      id: `test-invitation-${sequence}`,
      role: "SCHOOL_ADMIN",
      expiresAt: new Date(Date.now() + INVITATION_MS),
      ...overrides,
      organizationId,
      inviterId,
    },
  });
}
