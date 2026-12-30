import { PROGRAM_ALREADY_EXISTS } from "@fesvebi/shared/program";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { hasChanges } from "../../common/has-changes";
import { PrismaService } from "../../common/prisma.service";
import { TransactionService } from "../../common/transaction.service";
import type { Prisma, ScholarshipProgram } from "../../generated/prisma/client";
import { AuditService } from "../audit/audit.service";
import type { ProgramDto, ProgramUpdateDto } from "./dto/program.dto";
import type { ProgramUpdated } from "./program-updated";

/** The scholarship program of a school. A school has only one. */
@Injectable()
export class ProgramsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
  ) {}

  list(schoolId: string): Promise<ScholarshipProgram[]> {
    return this.prisma.scholarshipProgram.findMany({ where: { schoolId } });
  }

  create(
    schoolId: string,
    { slug, title, description }: ProgramDto,
    context: AuditContext,
  ): Promise<ScholarshipProgram> {
    return this.transactions.run(async (tx) => {
      // Two requests at once would both find no program.
      await tx.$queryRaw`SELECT 1 FROM "school" WHERE "id" = ${schoolId} FOR UPDATE`;
      if (await tx.scholarshipProgram.findFirst({ where: { schoolId } })) {
        throw new ConflictException({ code: PROGRAM_ALREADY_EXISTS });
      }
      const program = await tx.scholarshipProgram.create({
        data: { schoolId, slug, title, description },
      });
      await this.record(tx, context, undefined, program);
      return program;
    });
  }

  /** Saving the same texts again changes nothing. */
  update(
    schoolId: string,
    id: string,
    { slug, title, description }: ProgramUpdateDto,
    context: AuditContext,
  ): Promise<ScholarshipProgram> {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      const before = await tx.scholarshipProgram.findFirst({ where: { id, schoolId } });
      if (!before) throw new NotFoundException();
      if (!hasChanges(before, { slug, title, description })) return before;
      const after = await tx.scholarshipProgram.update({
        where: { id, schoolId },
        data: { slug, title, description },
      });
      await this.record(tx, context, before, after);
      emitAfterCommit<ProgramUpdated>({ name: "program.updated", schoolId });
      return after;
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    context: AuditContext,
    before: ScholarshipProgram | undefined,
    after: ScholarshipProgram,
  ): Promise<void> {
    return this.audit.record(tx, {
      ...context,
      entityType: "program",
      entityId: after.id,
      // Not the title and the description: they are free text. The slug is made from the title.
      fields: ["schoolId"],
      before,
      after,
    });
  }
}
