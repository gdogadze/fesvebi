import { APPLICATION_ALREADY_REVIEWED } from "@fesvebi/shared/school-application";
import { firstFreeSlug, slugFromName } from "@fesvebi/shared/school-slug";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { generateId } from "better-auth";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { PrismaService } from "../../common/prisma.service";
import { type DomainEvent, TransactionService } from "../../common/transaction.service";
import type { Prisma, School, SchoolApplication } from "../../generated/prisma/client";
import { AuditService } from "../audit/audit.service";
import { InvitationsService } from "../auth/invitations.service";
import { FilesService } from "../files/files.service";
import type {
  ApplicationDetailDto,
  ApplicationListQueryDto,
  ApplicationPageDto,
  ApplicationStateDto,
} from "./dto/school-application.dto";

interface ApplicationReviewed extends DomainEvent {
  name: "application.approved" | "application.rejected";
  applicationId: string;
}

/** What the operator does with the applications of schools. */
@Injectable()
export class ApplicationReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly files: FilesService,
    private readonly invitations: InvitationsService,
    private readonly audit: AuditService,
  ) {}

  /** The newest first. */
  async list({ status, cursor, limit }: ApplicationListQueryDto): Promise<ApplicationPageDto> {
    const rows = await this.prisma.schoolApplication.findMany({
      where: { status },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { municipality: true },
      // The cursor is the first row of the next page, not the last one of this page. That one may
      // be reviewed in the meantime and leave the filtered list, and skipping it would skip another.
      cursor: cursor ? { id: cursor } : undefined,
      take: limit + 1,
    });
    return {
      items: rows.slice(0, limit).map(summary),
      nextCursor: rows[limit]?.id ?? null,
    };
  }

  async detail(id: string, context: AuditContext): Promise<ApplicationDetailDto> {
    const application = await this.prisma.schoolApplication.findUnique({
      where: { id },
      include: { municipality: true },
    });
    if (!application) throw new NotFoundException();
    const { registryCode, contactName, contactEmail, contactPhone, reviewNote } = application;
    return {
      ...summary(application),
      registryCode,
      contactName,
      contactEmail,
      contactPhone,
      letterUrl: await this.files.getPrivateUrl(application.authorizationLetterFileId, context),
      reviewNote,
      reviewedAt: application.reviewedAt?.toISOString() ?? null,
    };
  }

  /** Creates the school with its organization and invites the contact as its first admin. */
  async approve(
    id: string,
    operatorId: string,
    context: AuditContext,
  ): Promise<ApplicationStateDto> {
    try {
      return await this.approveOnce(id, operatorId, context);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Someone took the slug or the registry code at the same moment. Now it can be seen.
      return this.approveOnce(id, operatorId, context);
    }
  }

  reject(
    id: string,
    reviewNote: string,
    operatorId: string,
    context: AuditContext,
  ): Promise<ApplicationStateDto> {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      const rejected = await review(tx, id, {
        status: "REJECTED",
        reviewedById: operatorId,
        reviewNote,
      });
      await this.record(tx, context, rejected);
      emitAfterCommit<ApplicationReviewed>({ name: "application.rejected", applicationId: id });
      return state(rejected);
    });
  }

  private approveOnce(
    id: string,
    operatorId: string,
    context: AuditContext,
  ): Promise<ApplicationStateDto> {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      const application = await review(tx, id, { status: "APPROVED", reviewedById: operatorId });
      const { id: schoolId, organizationId } = await createSchool(tx, application);
      const approved = await tx.schoolApplication.update({ where: { id }, data: { schoolId } });
      await this.invitations.create(tx, emitAfterCommit, {
        organizationId,
        email: application.contactEmail,
        role: "SCHOOL_ADMIN",
        inviterId: operatorId,
      });
      await this.record(tx, context, approved);
      emitAfterCommit<ApplicationReviewed>({ name: "application.approved", applicationId: id });
      return state(approved);
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    context: AuditContext,
    after: SchoolApplication,
  ): Promise<void> {
    return this.audit.record(tx, {
      ...context,
      entityType: "school_application",
      entityId: after.id,
      // Not the note: it is free text.
      fields: ["status", "schoolId"],
      before: { ...after, status: "SUBMITTED", schoolId: null },
      after,
    });
  }
}

/** Only one review of an application can pass: a second one waits for the first and finds it done. */
async function review(
  tx: Prisma.TransactionClient,
  id: string,
  decision: Pick<
    Prisma.SchoolApplicationUncheckedUpdateManyInput,
    "reviewedById" | "reviewNote"
  > & {
    status: "APPROVED" | "REJECTED";
  },
): Promise<SchoolApplication> {
  const [reviewed] = await tx.schoolApplication.updateManyAndReturn({
    where: { id, status: "SUBMITTED" },
    data: { ...decision, reviewedAt: new Date() },
  });
  if (reviewed) return reviewed;
  if (!(await tx.schoolApplication.findUnique({ where: { id } }))) throw new NotFoundException();
  throw new ConflictException({ code: APPLICATION_ALREADY_REVIEWED });
}

/** The operator does not become a member: the organization has none until the invitation. */
async function createSchool(
  tx: Prisma.TransactionClient,
  { schoolName: name, registryCode, municipalityId }: SchoolApplication,
): Promise<School> {
  if (await tx.school.findUnique({ where: { registryCode } })) {
    throw new ConflictException({ code: "SCHOOL_ALREADY_EXISTS" });
  }
  const slug = await freeSlug(tx, name);
  return tx.school.create({
    data: {
      name,
      registryCode,
      slug,
      slugs: { create: { slug } },
      municipality: { connect: { id: municipalityId } },
      organization: { create: { id: generateId(), name, slug, createdAt: new Date() } },
    },
  });
}

async function freeSlug(tx: Prisma.TransactionClient, name: string): Promise<string> {
  const base = slugFromName(name);
  const taken = await tx.schoolSlug.findMany({ where: { slug: { startsWith: base } } });
  return firstFreeSlug(base, new Set(taken.map(({ slug }) => slug)));
}

function summary({
  id,
  status,
  schoolName,
  municipality,
  createdAt,
}: Prisma.SchoolApplicationGetPayload<{ include: { municipality: true } }>) {
  return { id, status, schoolName, municipality, createdAt: createdAt.toISOString() };
}

function state({ id, status }: SchoolApplication): ApplicationStateDto {
  return { id, status };
}
