import { IDEMPOTENCY_KEY_REUSED } from "@fesvebi/shared/idempotency";
import { LEDGER_NEGATIVE_BALANCE } from "@fesvebi/shared/ledger";
import { isOperationAllowed } from "@fesvebi/shared/rounds/financial-operations";
import {
  BANK_DATE_AFTER_FUNDRAISING_END,
  BANK_DATE_AFTER_PLEDGE_EXPIRY,
  BANK_TRANSACTION_ALREADY_CONFIRMED,
  type ConfirmDonation,
  PLEDGE_NOT_CONFIRMABLE,
  ROUND_NOT_ACCEPTING_CONFIRMATIONS,
} from "@fesvebi/shared/school-pledge";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { PrismaService } from "../../common/prisma.service";
import {
  type DomainEvent,
  type EmitAfterCommit,
  TransactionService,
} from "../../common/transaction.service";
import type { BankConfirmation, LedgerEntry, Prisma, Round } from "../../generated/prisma/client";
import { AuditService } from "../audit/audit.service";
import { LedgerRepository, type NewLedgerEntry } from "./ledger.repository";

/** One financial request. Every entry has an author, so it always comes from a user. */
export interface LedgerRequest {
  roundId: string;
  idempotencyKey: string;
  context: AuditContext & { actorId: string };
}

/**
 * The rules of one kind of operation. It checks that the locked round allows it (§8.3), changes the
 * rows that follow the ledger, such as the status of a pledge, and returns the entries to write.
 * There is always an entry: without one a repeated request would not be recognised.
 */
export type LedgerOperation = (
  tx: Prisma.TransactionClient,
  round: Round,
  emitAfterCommit: EmitAfterCommit,
) => Promise<[NewLedgerEntry, ...NewLedgerEntry[]]>;

export interface LedgerBalances {
  NEW: bigint;
  CARRIED: bigint;
  /** What the round can still spend. */
  available: bigint;
}

interface DonationConfirmed extends DomainEvent {
  name: "donation.confirmed";
  roundId: string;
  pledgeId: string;
  /** What this confirmation wrote. By the time of the email it can be corrected. */
  receivedTetri: bigint;
}

/** The only writer of the ledger (§7 of the technical design). */
@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
    private readonly ledger: LedgerRepository,
  ) {}

  /** Computed from the entries every time: no balance is stored. */
  async getBalances(roundId: string): Promise<LedgerBalances> {
    const balances = await this.ledger.sumByOrigin(this.prisma, roundId);
    return { ...balances, available: balances.NEW + balances.CARRIED };
  }

  /** What the donors of the round gave: the confirmed donations with their corrections. */
  getConfirmedDonations(roundId: string): Promise<bigint> {
    return this.ledger.sumConfirmedDonations(this.prisma, roundId);
  }

  /** What was received for each of these pledges, with the corrections. Others have no entry. */
  getReceivedByPledge(pledgeIds: readonly string[]): Promise<Map<string, bigint>> {
    return this.ledger.sumDonationsByPledge(this.prisma, pledgeIds);
  }

  /**
   * Writes down a transfer that the accountant found in the bank statement (§7.4). The caller has
   * checked that the pledge belongs to the round, and the round to the school.
   */
  async confirmDonation(
    request: LedgerRequest,
    { pledgeId, ...transfer }: ConfirmDonation & { pledgeId: string },
  ): Promise<LedgerEntry> {
    const [entry] = await this.runOperation(request, async (tx, round, emitAfterCommit) => {
      const { recipientId } = await requireConfirmable(tx, round, pledgeId, transfer.bankDate);
      await tx.pledge.update({ where: { id: pledgeId }, data: { status: "CONFIRMED" } });
      await createConfirmation(tx, {
        ...transfer,
        pledgeId,
        roundId: round.id,
        recipientId,
        confirmedById: request.context.actorId,
      });
      const { receivedTetri, bankDate } = transfer;
      emitAfterCommit<DonationConfirmed>({
        name: "donation.confirmed",
        roundId: round.id,
        pledgeId,
        receivedTetri,
      });
      return [
        {
          type: "DONATION_CONFIRMED",
          origin: "NEW",
          amountTetri: receivedTetri,
          occurredAt: bankDate,
          pledgeId,
        },
      ];
    });
    // The key belongs to another operation of the round, so this is not a retry.
    if (entry?.type !== "DONATION_CONFIRMED" || entry.pledgeId !== pledgeId) {
      throw new ConflictException({ code: IDEMPOTENCY_KEY_REUSED });
    }
    return entry;
  }

  /**
   * The steps that all financial operations share (§7.3). The lock of the round makes concurrent
   * operations wait for each other, so each one sees the balance that the previous one left.
   *
   * A repeated key runs nothing and returns the entries of the first request. A public method
   * builds its result from these entries, so that the repeat gets the same answer.
   */
  protected async runOperation(
    request: LedgerRequest,
    operation: LedgerOperation,
  ): Promise<LedgerEntry[]> {
    try {
      return await this.transactions.run(async (tx, emitAfterCommit) => {
        const round = await lockRound(tx, request.roundId);
        const existing = await this.findExisting(tx, request);
        if (existing) return existing;
        const entries = await operation(tx, round, emitAfterCommit);
        return this.write(tx, request, entries);
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Either a request behind the lock of another round took the key after the check above, or
      // the violation belongs to the operation itself.
      const existing = await this.findExisting(this.prisma, request);
      if (!existing) throw error;
      return existing;
    }
  }

  private async findExisting(
    db: Prisma.TransactionClient,
    { roundId, idempotencyKey }: LedgerRequest,
  ): Promise<LedgerEntry[] | undefined> {
    const entries = await this.ledger.findByIdempotencyKey(db, idempotencyKey);
    const [first] = entries;
    if (!first) return undefined;
    // Not a retry, and the entries may belong to another school.
    if (first.roundId !== roundId) throw new ConflictException({ code: IDEMPOTENCY_KEY_REUSED });
    return entries;
  }

  private async write(
    tx: Prisma.TransactionClient,
    { roundId, idempotencyKey, context }: LedgerRequest,
    entries: readonly NewLedgerEntry[],
  ): Promise<LedgerEntry[]> {
    refuseSecondCarryover(entries);
    const owner = { roundId, idempotencyKey, createdById: context.actorId };
    const written = await this.ledger.insert(tx, owner, entries);
    const balances = await this.ledger.sumByOrigin(tx, roundId);
    if (balances.NEW < 0n || balances.CARRIED < 0n) {
      throw new ConflictException({ code: LEDGER_NEGATIVE_BALANCE });
    }
    for (const entry of written) await this.record(tx, context, entry);
    return written;
  }

  private record(
    tx: Prisma.TransactionClient,
    context: AuditContext,
    after: LedgerEntry,
  ): Promise<void> {
    return this.audit.record(tx, {
      ...context,
      entityType: "ledger_entry",
      entityId: after.id,
      // Not the note: it is free text.
      fields: [
        "roundId",
        "type",
        "origin",
        "amountTetri",
        "occurredAt",
        "pledgeId",
        "disbursementId",
        "refundId",
        "feeRecordId",
        "relatedEntryId",
        "sourceRoundId",
        "evidenceFileId",
      ],
      after,
    });
  }
}

async function lockRound(tx: Prisma.TransactionClient, id: string): Promise<Round> {
  await tx.$queryRaw`SELECT 1 FROM "round" WHERE "id" = ${id} FOR UPDATE`;
  const round = await tx.round.findUnique({ where: { id } });
  if (!round) throw new NotFoundException();
  return round;
}

/** The rules of §8.3 and §7.4. Both ends are the last moment that still counts. */
async function requireConfirmable(
  tx: Prisma.TransactionClient,
  { id: roundId, status, fundraisingEndsAt, recipientId }: Round,
  pledgeId: string,
  bankDate: Date,
): Promise<{ recipientId: string }> {
  const refuse = (code: string) => new ConflictException({ code });
  // Only a round that never collected money lacks its terms.
  if (!isOperationAllowed("confirmDonation", status) || !fundraisingEndsAt || !recipientId) {
    throw refuse(ROUND_NOT_ACCEPTING_CONFIRMATIONS);
  }
  if (bankDate > fundraisingEndsAt) throw refuse(BANK_DATE_AFTER_FUNDRAISING_END);
  const pledge = await tx.pledge.findUnique({ where: { id: pledgeId, roundId } });
  if (!pledge) throw new NotFoundException();
  if (pledge.status !== "PENDING" && pledge.status !== "EXPIRED") {
    throw refuse(PLEDGE_NOT_CONFIRMABLE);
  }
  // The bank date is the start of its day, so the day of the expiry still passes.
  if (bankDate > pledge.expiresAt) throw refuse(BANK_DATE_AFTER_PLEDGE_EXPIRY);
  return { recipientId };
}

/** Only the unique index sees a transfer that a pledge of another round took at the same time. */
async function createConfirmation(
  tx: Prisma.TransactionClient,
  data: Omit<BankConfirmation, "id" | "createdAt" | "reversedAt">,
): Promise<void> {
  try {
    await tx.bankConfirmation.create({ data });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    throw new ConflictException({ code: BANK_TRANSACTION_ALREADY_CONFIRMED });
  }
}

/** The last barrier behind the rules of the carryover itself, so reaching it is a bug. */
function refuseSecondCarryover(entries: readonly NewLedgerEntry[]): void {
  if (entries.some(({ type, origin }) => type === "CARRYOVER_OUT" && origin === "CARRIED")) {
    throw new Error("Carried money cannot be carried over again");
  }
}
