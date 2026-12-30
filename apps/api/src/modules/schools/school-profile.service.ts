import { SCHOOL_LOGO_UNUSABLE, SCHOOL_SLUG_TAKEN } from "@fesvebi/shared/school";
import { ConflictException, Injectable, UnprocessableEntityException } from "@nestjs/common";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { TransactionService } from "../../common/transaction.service";
import type { Prisma, School } from "../../generated/prisma/client";
import { AuditService } from "../audit/audit.service";
import { FilesService } from "../files/files.service";
import type { SchoolProfileDto, SchoolProfileUpdateDto } from "./dto/school-profile.dto";
import type { SchoolUpdated } from "./school-updated";

@Injectable()
export class SchoolProfileService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
  ) {}

  async describe(school: School): Promise<SchoolProfileDto> {
    const { name, slug, address, description, logoFileId, status } = school;
    const logoUrl = logoFileId ? await this.files.getPublicUrl(logoFileId) : null;
    return { name, slug, address, description, logoUrl, status };
  }

  async update(
    schoolId: string,
    { slug, address, description, logoFileId }: SchoolProfileUpdateDto,
    context: AuditContext,
  ): Promise<SchoolProfileDto> {
    const updated = await this.transactions.run(async (tx, emitAfterCommit) => {
      const before = await tx.school.findUniqueOrThrow({ where: { id: schoolId } });
      if (slug) await reserveSlug(tx, schoolId, slug);
      if (logoFileId && !(await this.files.isStored(tx, logoFileId, "SCHOOL_LOGO", schoolId))) {
        throw new UnprocessableEntityException({ code: SCHOOL_LOGO_UNUSABLE });
      }
      const after = await tx.school.update({
        where: { id: schoolId },
        data: { slug, address, description, logoFileId },
      });
      await this.audit.record(tx, {
        ...context,
        entityType: "school",
        entityId: schoolId,
        // Not the address and the description: they are free text.
        fields: ["slug", "logoFileId"],
        before,
        after,
      });
      emitAfterCommit<SchoolUpdated>({ name: "school.updated", schoolId });
      return after;
    });
    return this.describe(updated);
  }
}

/**
 * Keeps the slug for this school for good, or refuses one that another school has or once had.
 * Writing first makes a second school that wants it at the same moment wait and then lose.
 */
async function reserveSlug(
  tx: Prisma.TransactionClient,
  schoolId: string,
  slug: string,
): Promise<void> {
  await tx.schoolSlug.createMany({ data: { slug, schoolId }, skipDuplicates: true });
  const owner = await tx.schoolSlug.findUniqueOrThrow({ where: { slug } });
  if (owner.schoolId !== schoolId) throw new ConflictException({ code: SCHOOL_SLUG_TAKEN });
}
