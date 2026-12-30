import { SCHOOL_SUSPENDED } from "@fesvebi/shared/school";
import { ForbiddenException } from "@nestjs/common";
import type { School } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";
import type { PrismaService } from "../prisma.service";

export interface ActiveSchool {
  school: School;
  /** What the user is in this school. */
  role: SchoolRole;
}

/**
 * The session's active school, if the user is a member of it with one of `roles`. The membership
 * is read every time, so a removed member loses access at once.
 */
export async function findActiveSchool(
  prisma: PrismaService,
  userId: string,
  activeOrganizationId: string | null | undefined,
  roles: readonly SchoolRole[],
): Promise<ActiveSchool | null> {
  if (!activeOrganizationId) return null;
  const member = await prisma.member.findFirst({
    where: { userId, organizationId: activeOrganizationId, role: { in: [...roles] } },
    select: { role: true, organization: { select: { school: true } } },
  });
  const school = member?.organization.school;
  return school ? { school, role: member.role } : null;
}

/** The members of a suspended school only read, with the exceptions of the design doc, §9.11. */
export function refuseSuspended({ status }: School): void {
  if (status === "SUSPENDED") throw new ForbiddenException({ code: SCHOOL_SUSPENDED });
}
