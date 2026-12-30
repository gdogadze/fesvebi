import {
  PREVIOUS_ROUND_INVALID,
  PREVIOUS_ROUND_TAKEN,
  PROGRAM_NOT_FOUND,
  RECIPIENT_NOT_FOUND,
  ROUND_NOT_EDITABLE,
  ROUND_TERMS_LOCKED,
  roundDraftSchema,
} from "@fesvebi/shared/rounds/terms";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ZodValidationException } from "nestjs-zod";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { PrismaService } from "../../common/prisma.service";
import { TransactionService } from "../../common/transaction.service";
import type { Prisma, Round } from "../../generated/prisma/client";
import { AuditService } from "../audit/audit.service";
import type { RoundDraftDto } from "./dto/round.dto";

/** The rounds of a school and their terms. */
@Injectable()
export class RoundsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
  ) {}

  /** The newest round first. */
  list(schoolId: string): Promise<Round[]> {
    return this.prisma.round.findMany({
      where: { program: { schoolId } },
      orderBy: { number: "desc" },
    });
  }

  /** Adds a draft to the program of the school. */
  create(schoolId: string, terms: RoundDraftDto, context: AuditContext): Promise<Round> {
    return this.transactions.run(async (tx) => {
      const programId = await lockProgram(tx, schoolId);
      const { _max: last } = await tx.round.aggregate({
        where: { programId },
        _max: { number: true },
      });
      const number = (last.number ?? 0) + 1;
      await requireOwnRecipients(tx, schoolId, terms);
      await requireEarlierRound(tx, { programId, number }, terms.previousRoundId);
      const round = await tx.round
        .create({ data: { ...terms, programId, number } })
        .catch(explainTakenRound);
      await this.record(tx, context, undefined, round);
      return round;
    });
  }

  /** Changes only the sent terms. The result has to follow the rules between the terms too. */
  update(
    schoolId: string,
    id: string,
    changes: RoundDraftDto,
    context: AuditContext,
  ): Promise<Round> {
    return this.transactions.run(async (tx) => {
      const before = await lockRound(tx, schoolId, id);
      if (before.termsLockedAt) throw new ConflictException({ code: ROUND_TERMS_LOCKED });
      if (before.status !== "DRAFT") throw new ConflictException({ code: ROUND_NOT_EDITABLE });
      requireConsistentTerms({ ...before, ...changes });
      await requireOwnRecipients(tx, schoolId, changes);
      await requireEarlierRound(tx, before, changes.previousRoundId);
      const after = await tx.round
        .update({ where: { id }, data: changes })
        .catch(explainTakenRound);
      await this.record(tx, context, before, after);
      return after;
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    context: AuditContext,
    before: Round | undefined,
    after: Round,
  ): Promise<void> {
    return this.audit.record(tx, {
      ...context,
      entityType: "round",
      entityId: after.id,
      // Not the criteria and the other rules: they are free text.
      fields: [
        "programId",
        "number",
        "status",
        "goalTetri",
        "minScholarshipNetTetri",
        "fundraisingStartsAt",
        "fundraisingEndsAt",
        "disbursementDeadline",
        "carryoverDeadline",
        "recipientId",
        "disburserId",
        "previousRoundId",
      ],
      before,
      after,
    });
  }
}

/** Makes every other new round of the program wait, so that two never get the same number. */
async function lockProgram(tx: Prisma.TransactionClient, schoolId: string): Promise<string> {
  const [program] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "scholarship_program" WHERE "schoolId" = ${schoolId} FOR UPDATE`;
  if (!program) throw new ConflictException({ code: PROGRAM_NOT_FOUND });
  return program.id;
}

/** Until the transaction ends, nobody else changes the round, its status or its lock. */
async function lockRound(
  tx: Prisma.TransactionClient,
  schoolId: string,
  id: string,
): Promise<Round> {
  await tx.$queryRaw`
    SELECT 1 FROM "round"
    JOIN "scholarship_program" ON "scholarship_program"."id" = "round"."programId"
    WHERE "round"."id" = ${id} AND "scholarship_program"."schoolId" = ${schoolId}
    FOR UPDATE OF "round"`;
  const round = await tx.round.findFirst({ where: { id, program: { schoolId } } });
  if (!round) throw new NotFoundException();
  return round;
}

/** The request was valid alone, but it may not fit the terms that are already stored. */
function requireConsistentTerms(terms: RoundDraftDto): void {
  const { error } = roundDraftSchema.safeEncode(terms);
  if (error) throw new ZodValidationException(error);
}

async function requireOwnRecipients(
  tx: Prisma.TransactionClient,
  schoolId: string,
  { recipientId, disburserId }: RoundDraftDto,
): Promise<void> {
  const ids = [...new Set([recipientId, disburserId])].filter((id) => typeof id === "string");
  const found = await tx.recipientEntity.count({ where: { id: { in: ids }, schoolId } });
  if (found < ids.length) throw new UnprocessableEntityException({ code: RECIPIENT_NOT_FOUND });
}

/** Money moves only forward inside one program, so a round follows one with a lower number. */
async function requireEarlierRound(
  tx: Prisma.TransactionClient,
  { programId, number }: Pick<Round, "programId" | "number">,
  previousRoundId: string | null | undefined,
): Promise<void> {
  if (!previousRoundId) return;
  const previous = await tx.round.findFirst({
    where: { id: previousRoundId, programId, number: { lt: number } },
  });
  if (!previous) throw new BadRequestException({ code: PREVIOUS_ROUND_INVALID });
}

/** The number is safe behind the lock of the program, so only `previousRoundId` can be taken. */
function explainTakenRound(error: unknown): never {
  if (isUniqueViolation(error)) throw new ConflictException({ code: PREVIOUS_ROUND_TAKEN });
  throw error;
}
