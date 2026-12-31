import { IDEMPOTENCY_KEY_REUSED } from "@fesvebi/shared/idempotency";
import { LEDGER_NEGATIVE_BALANCE } from "@fesvebi/shared/ledger";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { PrismaService } from "../../common/prisma.service";
import { type EmitAfterCommit, TransactionService } from "../../common/transaction.service";
import type { LedgerEntry, Prisma, Round } from "../../generated/prisma/client";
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

/** The last barrier behind the rules of the carryover itself, so reaching it is a bug. */
function refuseSecondCarryover(entries: readonly NewLedgerEntry[]): void {
  if (entries.some(({ type, origin }) => type === "CARRYOVER_OUT" && origin === "CARRIED")) {
    throw new Error("Carried money cannot be carried over again");
  }
}
