import { LAST_SCHOOL_ADMIN } from "@fesvebi/shared/school-members";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { lockMembership } from "../../common/lock-membership";
import { PrismaService } from "../../common/prisma.service";
import { TransactionService } from "../../common/transaction.service";
import type { Invitation, School } from "../../generated/prisma/client";
import { AuditService } from "../audit/audit.service";
import { InvitationsService } from "../auth/invitations.service";
import type {
  PendingInvitationDto,
  SchoolInvitationDto,
  SchoolMembersDto,
} from "./dto/school-members.dto";

@Injectable()
export class SchoolMembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly invitations: InvitationsService,
    private readonly audit: AuditService,
  ) {}

  async list({ organizationId }: School, userId: string): Promise<SchoolMembersDto> {
    const [members, invitations] = await Promise.all([
      this.prisma.member.findMany({
        where: { organizationId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: { user: { select: { name: true, email: true } } },
      }),
      this.invitations.listPending(organizationId),
    ]);
    return {
      members: members.map(({ id, role, user, ...member }) => ({
        id,
        ...user,
        role,
        isSelf: member.userId === userId,
      })),
      invitations: invitations.map(pendingInvitation),
    };
  }

  invite(
    { id: schoolId, organizationId }: School,
    { email, role }: SchoolInvitationDto,
    inviterId: string,
    context: AuditContext,
  ): Promise<PendingInvitationDto> {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      const invitation = await this.invitations.create(tx, emitAfterCommit, {
        organizationId,
        email,
        role,
        inviterId,
      });
      await this.audit.record(tx, {
        ...context,
        // Not the invitation: its ID is the token of its link.
        entityType: "school",
        entityId: schoolId,
        fields: ["role"],
        after: invitation,
      });
      return pendingInvitation(invitation);
    });
  }

  async cancelInvitation(
    { id: schoolId, organizationId }: School,
    id: string,
    context: AuditContext,
  ): Promise<void> {
    await this.transactions.run(async (tx) => {
      const cancelled = await this.invitations.cancel(tx, { id, organizationId });
      await this.audit.record(tx, {
        ...context,
        // As in `invite`.
        entityType: "school",
        entityId: schoolId,
        fields: ["role"],
        before: cancelled,
      });
    });
  }

  /** The school guard reads the membership on every request, so the access ends with the row. */
  async remove(
    { id: schoolId, organizationId }: School,
    id: string,
    context: AuditContext,
  ): Promise<void> {
    await this.transactions.run(async (tx) => {
      // Otherwise two admins who remove each other would both still see the other one.
      await lockMembership(tx, organizationId);
      const member = await tx.member.findFirst({ where: { id, organizationId } });
      if (!member) throw new NotFoundException();
      if (member.role === "SCHOOL_ADMIN") {
        const admins = await tx.member.count({ where: { organizationId, role: "SCHOOL_ADMIN" } });
        if (admins === 1) throw new ConflictException({ code: LAST_SCHOOL_ADMIN });
      }
      await tx.member.delete({ where: { id } });
      await this.audit.record(tx, {
        ...context,
        entityType: "member",
        entityId: id,
        fields: ["schoolId", "userId", "role"],
        before: { ...member, schoolId },
      });
    });
  }
}

function pendingInvitation({ id, email, role, expiresAt }: Invitation): PendingInvitationDto {
  return { id, email, role, expiresAt: expiresAt.toISOString() };
}
