import { ROUND_NOT_ACCEPTING_PLEDGES } from "@fesvebi/shared/pledge";
import { RECIPIENT_NOT_VERIFIED } from "@fesvebi/shared/recipient";
import { isOperationAllowed } from "@fesvebi/shared/rounds/financial-operations";
import { ROUND_NOT_FOUND } from "@fesvebi/shared/rounds/public-round";
import { type RoundStatus, roundStatusSchema } from "@fesvebi/shared/rounds/status";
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
  allowedTransitions,
  canResume,
  isPublicStatus,
  ROUND_TRANSITION_CONDITION_NOT_MET,
  ROUND_TRANSITION_NOT_ALLOWED,
  ROUND_TRANSITION_NOT_AVAILABLE,
  ROUND_TRANSITION_REASON_REQUIRED,
} from "@fesvebi/shared/rounds/transitions";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ZodValidationException } from "nestjs-zod";
import { Clock } from "../../common/clock";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { refuseSuspended } from "../../common/guards/active-school";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { hasChanges } from "../../common/has-changes";
import { newestFirst, toPage } from "../../common/pagination";
import { PrismaService } from "../../common/prisma.service";
import { type EmitAfterCommit, TransactionService } from "../../common/transaction.service";
import {
  Prisma,
  type RecipientEntity,
  type Round,
  type School,
} from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";
import { AuditService } from "../audit/audit.service";
import { LedgerService } from "../ledger/ledger.service";
import type { OperatorRoundListQueryDto, RoundDraftDto, RoundTransitionDto } from "./dto/round.dto";
import { unmetConditions } from "./round-conditions";
import type { RoundTermsLocked } from "./round-terms-locked";
import type { RoundTransitioned } from "./round-transitioned";

const DAY_MS = 24 * 60 * 60 * 1_000;

/** Members of a school reach only its own rounds. */
export type TransitionActor =
  { role: SchoolRole; schoolId: string } | { role: "OPERATOR" | "SYSTEM"; schoolId?: undefined };

/** Where the scheduled job moves rounds when their date comes. */
export type ScheduledStatus = "FUNDRAISING" | "DISBURSING";

/** A suspended school does not begin to take new money (§9.11). */
const CLOSED_TO_SUSPENDED_SCHOOL: readonly RoundStatus[] = ["IN_REVIEW", "READY", "FUNDRAISING"];

const PUBLIC_STATUSES = roundStatusSchema.options.filter(isPublicStatus);

/** Not the account: the operator reads bank details only in the detail of the school. */
const ROUND_RECIPIENT = { legalName: true, type: true, verifiedAt: true } as const;

/** The rounds of a school and their terms. */
@Injectable()
export class RoundsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
    private readonly ledger: LedgerService,
  ) {}

  /** The newest round first. */
  list(schoolId: string): Promise<Round[]> {
    return this.prisma.round.findMany({
      where: { program: { schoolId } },
      orderBy: { number: "desc" },
    });
  }

  /** For the operator, who is not a member of any school. The newest round first. */
  async listOfAllSchools({ status, ...page }: OperatorRoundListQueryDto) {
    const rows = await this.prisma.round.findMany({
      ...newestFirst(page),
      // A round has no `createdAt`, but its ID starts with the time.
      orderBy: { id: "desc" },
      where: { status },
      include: {
        program: { select: { title: true, school: { select: { name: true, slug: true } } } },
        recipient: { select: ROUND_RECIPIENT },
        disburser: { select: ROUND_RECIPIENT },
        previousRound: { select: { number: true } },
      },
    });
    return toPage(rows, page.limit, ({ recipient, disburser, previousRound, ...round }) => ({
      ...round,
      school: round.program.school,
      recipient: recipient && withIsoTime(recipient),
      disburser: disburser && withIsoTime(disburser),
      previousRoundNumber: previousRound?.number ?? null,
    }));
  }

  /** The IDs of the rounds that the scheduled job has to move to `to` now (§8.2). */
  async listDue(to: ScheduledStatus): Promise<string[]> {
    const reached = { lte: this.clock.now() };
    const due: Record<ScheduledStatus, Prisma.RoundWhereInput> = {
      // The round of a suspended school waits until the school is active again.
      FUNDRAISING: {
        status: "READY",
        fundraisingStartsAt: reached,
        program: { school: { status: { not: "SUSPENDED" } } },
      },
      DISBURSING: { status: "FUNDRAISING", fundraisingEndsAt: reached },
    };
    const rounds = await this.prisma.round.findMany({ where: due[to], select: { id: true } });
    return rounds.map(({ id }) => id);
  }

  /** What everyone sees of a round. One that is not public yet looks as if it did not exist. */
  async findPublic(id: string) {
    const round = await this.prisma.round.findFirst({
      where: { id, status: { in: PUBLIC_STATUSES } },
      include: {
        program: { include: { school: true } },
        recipient: { select: ROUND_RECIPIENT },
        disburser: { select: { legalName: true, type: true } },
      },
    });
    if (!round) throw new NotFoundException({ code: ROUND_NOT_FOUND });
    const { program, termsLockedAt, ...terms } = round;
    const { name, slug, status } = program.school;
    const recipientVerified = Boolean(round.recipient?.verifiedAt);
    return {
      ...terms,
      confirmedTetri: await this.ledger.getConfirmedDonations(id),
      program: { title: program.title, description: program.description },
      school: { name, slug, suspended: status === "SUSPENDED" },
      recipientVerified,
      pledgeAllowed: recipientVerified && isCollecting(round, program.school, this.clock.now()),
      termsLocked: termsLockedAt !== null,
    };
  }

  /** The public rounds of a school, the newest first. */
  async listPublic(schoolId: string) {
    const rounds = await this.prisma.round.findMany({
      where: { program: { schoolId }, status: { in: PUBLIC_STATUSES } },
      orderBy: { number: "desc" },
      include: { program: { select: { title: true } } },
    });
    return Promise.all(
      rounds.map(async (round) => ({
        ...round,
        confirmedTetri: await this.ledger.getConfirmedDonations(round.id),
      })),
    );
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

  /**
   * Changes only the sent terms. The result has to follow the rules between the terms too. Saving
   * the same terms again changes nothing.
   */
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
      if (!hasChanges<Round>(before, changes)) return before;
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

  /**
   * Moves the round to another status (§8.2). The lock makes a second request wait, and it then
   * finds the new status.
   */
  transition(
    id: string,
    { to, reason }: RoundTransitionDto,
    { role, schoolId }: TransitionActor,
    context: AuditContext,
  ): Promise<Round> {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      const before = await lockRound(tx, schoolId, id);
      const from = before.status;
      const allowed = allowedTransitions(from, role).find((transition) => transition.to === to);
      if (!allowed && !canResume(before, to, role)) {
        throw new ConflictException({ code: ROUND_TRANSITION_NOT_ALLOWED });
      }
      if (allowed?.reasonRequired && !reason) {
        throw new BadRequestException({ code: ROUND_TRANSITION_REASON_REQUIRED });
      }
      // Closing needs the balance and the report, which do not exist yet.
      if (to === "CLOSED") throw new ConflictException({ code: ROUND_TRANSITION_NOT_AVAILABLE });
      if (CLOSED_TO_SUSPENDED_SCHOOL.includes(to)) refuseSuspended(before.program.school);
      const errors = unmetConditions(before, to, role, this.clock.now());
      if (errors.length > 0) {
        throw new ConflictException({ code: ROUND_TRANSITION_CONDITION_NOT_MET, errors });
      }
      const after = await tx.round.update({
        where: { id },
        data: { status: to, ...explanation(from, to, reason) },
      });
      await this.audit.record<Round>(tx, {
        ...context,
        entityType: "round",
        entityId: id,
        // Not the reason and the note: they are free text.
        fields: ["status", "statusBeforeSuspend"],
        before,
        after,
      });
      emitAfterCommit<RoundTransitioned>({ name: "round.transitioned", roundId: id, from, to });
      return after;
    });
  }

  /**
   * Prepares the round for a pledge that the same transaction creates: refuses when the round takes
   * none now, and freezes the terms with the first one (§9.3). Returns when the pledge expires and
   * the verified bank details. Use these and do not read them again: the school can change them.
   */
  async acceptPledge(
    tx: Prisma.TransactionClient,
    emitAfterCommit: EmitAfterCommit,
    id: string,
  ): Promise<{ expiresAt: Date; recipient: RecipientEntity }> {
    const round = await findAndLock(tx, undefined, id);
    if (!round || !isPublicStatus(round.status)) {
      throw new NotFoundException({ code: ROUND_NOT_FOUND });
    }
    refuseSuspended(round.program.school);
    const now = this.clock.now();
    if (!isCollecting(round, round.program.school, now)) {
      throw new ConflictException({ code: ROUND_NOT_ACCEPTING_PLEDGES });
    }
    const { recipient } = round;
    if (!recipient?.verifiedAt) throw new ConflictException({ code: RECIPIENT_NOT_VERIFIED });
    if (!round.termsLockedAt) {
      await tx.round.update({ where: { id }, data: { termsLockedAt: now } });
      emitAfterCommit<RoundTermsLocked>({ name: "round.termsLocked", roundId: id });
    }
    const expiresAt = new Date(now.getTime() + round.pledgeExpiryDays * DAY_MS);
    return { expiresAt, recipient };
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

/** §8.3: only while the money is collected, inside its days, and not for a suspended school. */
function isCollecting(
  { status, fundraisingStartsAt, fundraisingEndsAt }: Round,
  school: School,
  now: Date,
): boolean {
  if (!isOperationAllowed("createPledge", status) || school.status !== "ACTIVE") return false;
  if (!fundraisingStartsAt || !fundraisingEndsAt) return false;
  return fundraisingStartsAt <= now && now <= fundraisingEndsAt;
}

function withIsoTime<Recipient extends { verifiedAt: Date | null }>(recipient: Recipient) {
  return { ...recipient, verifiedAt: recipient.verifiedAt?.toISOString() ?? null };
}

/** Makes every other new round of the program wait, so that two never get the same number. */
async function lockProgram(tx: Prisma.TransactionClient, schoolId: string): Promise<string> {
  const [program] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "scholarship_program" WHERE "schoolId" = ${schoolId} FOR UPDATE`;
  if (!program) throw new ConflictException({ code: PROGRAM_NOT_FOUND });
  return program.id;
}

/**
 * Until the transaction ends, nobody else changes the round, its status or its lock. Without a
 * school it finds the round of any school, for the operator and the system.
 */
async function lockRound(tx: Prisma.TransactionClient, schoolId: string | undefined, id: string) {
  const round = await findAndLock(tx, schoolId, id);
  if (!round) throw new NotFoundException();
  return round;
}

async function findAndLock(tx: Prisma.TransactionClient, schoolId: string | undefined, id: string) {
  const ofSchool =
    schoolId === undefined
      ? Prisma.empty
      : Prisma.sql`AND "scholarship_program"."schoolId" = ${schoolId}`;
  await tx.$queryRaw`
    SELECT 1 FROM "round"
    JOIN "scholarship_program" ON "scholarship_program"."id" = "round"."programId"
    WHERE "round"."id" = ${id} ${ofSchool}
    FOR UPDATE OF "round"`;
  return tx.round.findFirst({
    where: { id, program: { schoolId } },
    include: { recipient: true, disburser: true, program: { include: { school: true } } },
  });
}

/** What the transition says about itself, and what it makes out of date. */
function explanation(
  from: RoundStatus,
  to: RoundStatus,
  reason: string | undefined,
): Prisma.RoundUpdateInput {
  if (to === "DRAFT") return { reviewNote: reason };
  if (to === "SUSPENDED") return { statusBeforeSuspend: from, statusReason: reason };
  if (to === "CANCELLED") return { statusBeforeSuspend: null, statusReason: reason };
  if (from === "SUSPENDED") return { statusBeforeSuspend: null, statusReason: null };
  return {};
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
