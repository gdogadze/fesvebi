import { Injectable } from "@nestjs/common";
import type { LedgerEntry, Prisma } from "../../generated/prisma/client";
import type { FundOrigin } from "../../generated/prisma/enums";

/** What an operation decides about an entry. `LedgerService` adds the rest. */
export type NewLedgerEntry = Pick<LedgerEntry, "type" | "origin" | "amountTetri" | "occurredAt"> &
  Partial<
    Pick<
      LedgerEntry,
      | "pledgeId"
      | "disbursementId"
      | "refundId"
      | "feeRecordId"
      | "relatedEntryId"
      | "sourceRoundId"
      | "evidenceFileId"
      | "note"
    >
  >;

/** What all entries of one request have in common. */
type EntryOwner = Pick<LedgerEntry, "roundId" | "idempotencyKey" | "createdById">;

/** Corrections of other entries, for example of a fee, do not change what was donated. */
const DONATIONS = {
  OR: [
    { type: "DONATION_CONFIRMED" },
    { type: "CORRECTION", relatedEntry: { type: "DONATION_CONFIRMED" } },
  ],
} satisfies Prisma.LedgerEntryWhereInput;

/** The queries of the ledger. Only `LedgerService` uses it, so the module does not export it. */
@Injectable()
export class LedgerRepository {
  /** Every entry needs its own key, so the second one of a request gets `<key>:2`. */
  async insert(
    tx: Prisma.TransactionClient,
    { idempotencyKey, ...owner }: EntryOwner,
    entries: readonly NewLedgerEntry[],
  ): Promise<LedgerEntry[]> {
    const written: LedgerEntry[] = [];
    for (const [index, entry] of entries.entries()) {
      const key = index === 0 ? idempotencyKey : `${idempotencyKey}:${index + 1}`;
      const data = { ...entry, ...owner, idempotencyKey: key };
      written.push(await tx.ledgerEntry.create({ data }));
    }
    return written;
  }

  /** The entries that a request with this key has written, in the same order. */
  findByIdempotencyKey(
    db: Prisma.TransactionClient,
    idempotencyKey: string,
  ): Promise<LedgerEntry[]> {
    return db.ledgerEntry.findMany({
      where: {
        OR: [{ idempotencyKey }, { idempotencyKey: { startsWith: `${idempotencyKey}:` } }],
      },
      orderBy: { idempotencyKey: "asc" },
    });
  }

  async sumByOrigin(
    db: Prisma.TransactionClient,
    roundId: string,
  ): Promise<Record<FundOrigin, bigint>> {
    const sums = await db.ledgerEntry.groupBy({
      by: ["origin"],
      where: { roundId },
      _sum: { amountTetri: true },
    });
    const sumOf = (origin: FundOrigin) =>
      sums.find((sum) => sum.origin === origin)?._sum.amountTetri ?? 0n;
    return { NEW: sumOf("NEW"), CARRIED: sumOf("CARRIED") };
  }

  async sumConfirmedDonations(db: Prisma.TransactionClient, roundId: string): Promise<bigint> {
    const { _sum: sum } = await db.ledgerEntry.aggregate({
      where: { roundId, ...DONATIONS },
      _sum: { amountTetri: true },
    });
    return sum.amountTetri ?? 0n;
  }

  /** A correction belongs to the pledge of the entry that it corrects. */
  async sumDonationsByPledge(
    db: Prisma.TransactionClient,
    pledgeIds: readonly string[],
  ): Promise<Map<string, bigint>> {
    const donations = await db.ledgerEntry.findMany({
      where: { type: "DONATION_CONFIRMED", pledgeId: { in: [...pledgeIds] } },
      include: { relatedEntries: { where: { type: "CORRECTION" } } },
    });
    const sums = new Map<string, bigint>();
    for (const { pledgeId, amountTetri, relatedEntries } of donations) {
      if (!pledgeId) continue;
      const received = relatedEntries.reduce((sum, entry) => sum + entry.amountTetri, amountTetri);
      sums.set(pledgeId, (sums.get(pledgeId) ?? 0n) + received);
    }
    return sums;
  }
}
