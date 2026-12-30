import { SCHOOL_MEMBER_EXISTS } from "@fesvebi/shared/school-members";
import { APIError } from "better-auth/api";
import type { PrismaClient } from "../../generated/prisma/client";

/**
 * Better Auth asks for no permission here, only for a membership. Leaving would go around the audit
 * and the rule about the last admin, and the lists would show the addresses of all members to an
 * accountant. Our own endpoint shows an invitation, and an invitation that nobody wants expires.
 */
export const DISABLED_MEMBERSHIP_PATHS = [
  "/organization/leave",
  "/organization/list-members",
  "/organization/list-invitations",
  "/organization/get-full-organization",
  "/organization/get-invitation",
  "/organization/list-user-invitations",
  "/organization/reject-invitation",
];

/**
 * Better Auth itself would make a member a second time. This gives the reason; of two invitations
 * accepted at the same moment, the unique index of `member` stops one.
 */
export function refuseSecondMembership(prisma: PrismaClient) {
  return async ({
    invitation: { organizationId },
    user: { id: userId },
  }: {
    invitation: { organizationId: string };
    user: { id: string };
  }): Promise<void> => {
    const member = await prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (member) throw new APIError("CONFLICT", { code: SCHOOL_MEMBER_EXISTS });
  };
}
