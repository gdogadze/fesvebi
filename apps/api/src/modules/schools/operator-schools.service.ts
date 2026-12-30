import { SCHOOL_ALREADY_EXISTS } from "@fesvebi/shared/school";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { newestFirst, toPage } from "../../common/pagination";
import { PrismaService } from "../../common/prisma.service";
import { requireMunicipality } from "../../common/require-municipality";
import { TransactionService } from "../../common/transaction.service";
import type { Prisma, School } from "../../generated/prisma/client";
import type { SchoolStatus } from "../../generated/prisma/enums";
import { AuditService } from "../audit/audit.service";
import type {
  OperatorSchoolDetailDto,
  OperatorSchoolListQueryDto,
  OperatorSchoolPageDto,
  OperatorSchoolUpdateDto,
} from "./dto/operator-school.dto";
import type { PendingInvitationDto } from "./dto/school-members.dto";
import { RecipientsService } from "./recipients.service";
import { SchoolMembersService } from "./school-members.service";
import type { SchoolUpdated } from "./school-updated";

/** What the operator does with a school, suspended or not. The operator is not a member of it. */
@Injectable()
export class OperatorSchoolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly members: SchoolMembersService,
    private readonly recipients: RecipientsService,
    private readonly audit: AuditService,
  ) {}

  async list({ status, ...page }: OperatorSchoolListQueryDto): Promise<OperatorSchoolPageDto> {
    const rows = await this.prisma.school.findMany({
      ...newestFirst(page),
      where: { status },
      include: {
        municipality: true,
        recipients: { where: { verifiedAt: null }, select: { id: true }, take: 1 },
      },
    });
    return toPage(rows, page.limit, ({ recipients, ...school }) => ({
      ...summary(school),
      hasUnverifiedRecipient: recipients.length > 0,
    }));
  }

  async detail(id: string, operatorId: string): Promise<OperatorSchoolDetailDto> {
    const school = await this.prisma.school.findUnique({
      where: { id },
      include: { municipality: true },
    });
    if (!school) throw new NotFoundException();
    const { slug, registryCode } = school;
    const [people, recipients] = await Promise.all([
      this.members.list(school, operatorId),
      this.recipients.list(id),
    ]);
    return { ...summary(school), slug, registryCode, ...people, recipients };
  }

  async update(
    id: string,
    changes: OperatorSchoolUpdateDto,
    operatorId: string,
    context: AuditContext,
  ): Promise<OperatorSchoolDetailDto> {
    try {
      await this.transactions.run(async (tx, emitAfterCommit) => {
        await this.correct(tx, id, changes, context);
        emitAfterCommit<SchoolUpdated>({ name: "school.updated", schoolId: id });
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw new ConflictException({ code: SCHOOL_ALREADY_EXISTS });
    }
    return this.detail(id, operatorId);
  }

  /** Repeating it changes nothing, so it leaves no second entry in the audit log. */
  async changeStatus(
    id: string,
    status: SchoolStatus,
    operatorId: string,
    context: AuditContext,
  ): Promise<OperatorSchoolDetailDto> {
    await this.transactions.run(async (tx, emitAfterCommit) => {
      const before = await findSchool(tx, id);
      const [after] = await tx.school.updateManyAndReturn({
        where: { id, status: { not: status } },
        data: { status },
      });
      if (!after) return;
      await this.audit.record(tx, {
        ...context,
        entityType: "school",
        entityId: id,
        fields: ["status"],
        before,
        after,
      });
      emitAfterCommit<SchoolUpdated>({ name: "school.updated", schoolId: id });
    });
    return this.detail(id, operatorId);
  }

  async inviteAdmin(
    id: string,
    email: string,
    operatorId: string,
    context: AuditContext,
  ): Promise<PendingInvitationDto> {
    const school = await findSchool(this.prisma, id);
    return this.members.invite(school, { email, role: "SCHOOL_ADMIN" }, operatorId, context);
  }

  async cancelInvitation(id: string, invitationId: string, context: AuditContext): Promise<void> {
    const school = await findSchool(this.prisma, id);
    await this.members.cancelInvitation(school, invitationId, context);
  }

  private async correct(
    tx: Prisma.TransactionClient,
    id: string,
    { name, registryCode, municipalityId }: OperatorSchoolUpdateDto,
    context: AuditContext,
  ): Promise<void> {
    const before = await findSchool(tx, id);
    if (municipalityId) await requireMunicipality(tx, municipalityId);
    const after = await tx.school.update({
      where: { id },
      data: {
        name,
        registryCode,
        municipality: municipalityId ? { connect: { id: municipalityId } } : undefined,
        // The organization has its own copy of the name, for invitations and the school panel.
        organization: { update: { name } },
      },
    });
    await this.audit.record(tx, {
      ...context,
      entityType: "school",
      entityId: id,
      // Not the name: it is free text.
      fields: ["registryCode", "municipalityId"],
      before,
      after,
    });
  }
}

async function findSchool(client: Prisma.TransactionClient, id: string): Promise<School> {
  const school = await client.school.findUnique({ where: { id } });
  if (!school) throw new NotFoundException();
  return school;
}

function summary({
  id,
  status,
  name,
  municipality,
  createdAt,
}: Prisma.SchoolGetPayload<{ include: { municipality: true } }>) {
  return { id, status, name, municipality, createdAt: createdAt.toISOString() };
}
