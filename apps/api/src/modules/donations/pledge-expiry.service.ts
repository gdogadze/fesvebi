import {
  transferBlockOf,
  type TransferInstructions,
  transferInstructionsOf,
} from "@fesvebi/shared/pledge";
import { financialOperations } from "@fesvebi/shared/rounds/financial-operations";
import { Injectable } from "@nestjs/common";
import { Clock } from "../../common/clock";
import { PrismaService } from "../../common/prisma.service";
import { type DomainEvent, TransactionService } from "../../common/transaction.service";
import type { Prisma } from "../../generated/prisma/client";

const DAY_MS = 24 * 60 * 60 * 1_000;

/** Keeps a transaction and its memory small on the free plan of the server. */
export const BATCH_SIZE = 50;

interface PledgeExpiring extends DomainEvent {
  name: "pledge.expiring";
  pledgeId: string;
  /** The verified bank details. By the time of the email the school can have changed them. */
  instructions: TransferInstructions;
}

/**
 * What the scheduled job does with pledges that wait too long (§3). Only the donor and the list of
 * the accountant need it: whether a transfer came in time is checked when it is confirmed (§7.4).
 */
@Injectable()
export class PledgeExpiryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly clock: Clock,
  ) {}

  /** Reminds each donor once, in the last day of the pledge. Returns how many. */
  sendExpiryReminders(): Promise<number> {
    const now = this.clock.now();
    return inBatches(() => this.remindBatch(now));
  }

  /** Returns how many pledges expired. */
  expirePledges(): Promise<number> {
    const now = this.clock.now();
    return inBatches(async () => {
      const due = await this.prisma.pledge.findMany({
        where: { status: "PENDING", expiresAt: { lte: now } },
        select: { id: true },
        take: BATCH_SIZE,
      });
      const { count } = await this.prisma.pledge.updateMany({
        // The status again: the accountant can have confirmed a pledge after it was listed.
        where: { id: { in: due.map(({ id }) => id) }, status: "PENDING" },
        data: { status: "EXPIRED" },
      });
      return { listed: due.length, done: count };
    });
  }

  private remindBatch(now: Date): Promise<Batch> {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      const due = await tx.pledge.findMany({
        where: dueForReminder(now),
        include: {
          round: { include: { recipient: true, program: { include: { school: true } } } },
        },
        take: BATCH_SIZE,
      });
      // Prisma reads the related rows after the pledges, so they can have changed in between. A
      // pledge that is left out stays unmarked, and the next query sees the change.
      const sendable = due.filter((pledge) => !transferBlockOf(pledge, now));
      // Another tick can have taken a listed pledge, and the accountant can have confirmed it.
      const reminded = await tx.pledge.updateManyAndReturn({
        where: {
          id: { in: sendable.map(({ id }) => id) },
          status: "PENDING",
          expiryReminderSentAt: null,
        },
        data: { expiryReminderSentAt: now },
        select: { id: true },
      });
      const remindedIds = new Set(reminded.map(({ id }) => id));
      for (const { id, referenceCode, round } of sendable) {
        if (!remindedIds.has(id) || !round.recipient) continue;
        emitAfterCommit<PledgeExpiring>({
          name: "pledge.expiring",
          pledgeId: id,
          instructions: transferInstructionsOf(round.recipient, referenceCode),
        });
      }
      return { listed: due.length, done: reminded.length };
    });
  }
}

/**
 * The reminder asks for a transfer, so the query leaves out what `transferBlockOf` refuses (§9.3).
 * Otherwise the pledges that wait for a change would fill every batch.
 */
function dueForReminder(now: Date): Prisma.PledgeWhereInput {
  return {
    status: "PENDING",
    expiryReminderSentAt: null,
    expiresAt: { gt: now, lte: new Date(now.getTime() + DAY_MS) },
    round: {
      status: { in: [...financialOperations.requestTransfer] },
      fundraisingEndsAt: { gte: now },
      recipient: { verifiedAt: { not: null } },
      program: { school: { status: "ACTIVE" } },
    },
  };
}

interface Batch {
  listed: number;
  done: number;
}

/** A pledge is not listed again after its batch, unless its round changes back, so this ends. */
async function inBatches(runBatch: () => Promise<Batch>): Promise<number> {
  let total = 0;
  for (;;) {
    const { listed, done } = await runBatch();
    total += done;
    if (listed < BATCH_SIZE) return total;
  }
}
