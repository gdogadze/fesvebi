import { RECIPIENT_CHANGED } from "@fesvebi/shared/recipient";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { hasChanges } from "../../common/has-changes";
import { PrismaService } from "../../common/prisma.service";
import { TransactionService } from "../../common/transaction.service";
import type { Prisma, RecipientEntity } from "../../generated/prisma/client";
import { AuditService } from "../audit/audit.service";
import type { RecipientDetailDto, RecipientDto, RecipientUpdateDto } from "./dto/recipient.dto";
import type { SchoolUpdated } from "./school-updated";

/** The bank details to which donors send money. Only verified ones may be used in a round. */
@Injectable()
export class RecipientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
  ) {}

  async list(schoolId: string): Promise<RecipientDetailDto[]> {
    const recipients = await this.prisma.recipientEntity.findMany({
      where: { schoolId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return recipients.map(describe);
  }

  async create(
    schoolId: string,
    details: RecipientDto,
    context: AuditContext,
  ): Promise<RecipientDetailDto> {
    const created = await this.transactions.run(async (tx) => {
      const recipient = await tx.recipientEntity.create({ data: { ...details, schoolId } });
      await this.record(tx, context, undefined, recipient);
      return recipient;
    });
    return describe(created);
  }

  /** Any change takes the verification away. Saving the same details again changes nothing. */
  async update(
    schoolId: string,
    id: string,
    changes: RecipientUpdateDto,
    context: AuditContext,
  ): Promise<RecipientDetailDto> {
    const updated = await this.transactions.run(async (tx, emitAfterCommit) => {
      const before = await tx.recipientEntity.findFirst({ where: { id, schoolId } });
      if (!before) throw new NotFoundException();
      if (!hasChanges(before, changes)) return before;
      const after = await tx.recipientEntity.update({
        where: { id, schoolId },
        data: {
          ...changes,
          revision: { increment: 1 },
          verifiedAt: null,
          verifiedById: null,
        },
      });
      await this.record(tx, context, before, after);
      // The public pages of the rounds show who receives and pays out the money, and whether
      // they take pledges.
      emitAfterCommit<SchoolUpdated>({ name: "school.updated", schoolId });
      return after;
    });
    return describe(updated);
  }

  /**
   * Verifies the details that the operator has seen. If the school has changed them since, they
   * stay unverified. Repeating it changes nothing.
   */
  async verify(
    id: string,
    revision: number,
    operatorId: string,
    context: AuditContext,
  ): Promise<RecipientDetailDto> {
    const verified = await this.transactions.run(async (tx, emitAfterCommit) => {
      const before = await tx.recipientEntity.findUnique({ where: { id } });
      if (!before) throw new NotFoundException();
      const [after] = await tx.recipientEntity.updateManyAndReturn({
        where: { id, revision, verifiedAt: null },
        data: { verifiedAt: new Date(), verifiedById: operatorId },
      });
      if (after) {
        await this.record(tx, context, before, after);
        // Rounds that collect money for these details take pledges again.
        emitAfterCommit<SchoolUpdated>({ name: "school.updated", schoolId: after.schoolId });
        return after;
      }
      const current = await tx.recipientEntity.findUniqueOrThrow({ where: { id } });
      if (current.revision !== revision) throw new ConflictException({ code: RECIPIENT_CHANGED });
      return current;
    });
    return describe(verified);
  }

  private record(
    tx: Prisma.TransactionClient,
    context: AuditContext,
    before: RecipientEntity | undefined,
    after: RecipientEntity,
  ): Promise<void> {
    return this.audit.record(tx, {
      ...context,
      entityType: "recipient",
      entityId: after.id,
      // Not the names and the payment purpose: they are free text.
      fields: [
        "schoolId",
        "type",
        "identificationCode",
        "accountEnding",
        "treasuryCode",
        "revision",
        "verifiedAt",
      ],
      before: before && withAccountEnding(before),
      after: withAccountEnding(after),
    });
  }
}

/** The audit log has to show that the account changed, but never holds its full number. */
function withAccountEnding(recipient: RecipientEntity) {
  return { ...recipient, accountEnding: recipient.iban.slice(-4) };
}

function describe({
  id,
  type,
  legalName,
  identificationCode,
  accountHolder,
  iban,
  bankName,
  treasuryCode,
  paymentPurposeTemplate,
  revision,
  verifiedAt,
}: RecipientEntity): RecipientDetailDto {
  return {
    id,
    type,
    legalName,
    identificationCode,
    accountHolder,
    iban,
    bankName,
    treasuryCode,
    paymentPurposeTemplate,
    revision,
    verifiedAt: verifiedAt?.toISOString() ?? null,
  };
}
