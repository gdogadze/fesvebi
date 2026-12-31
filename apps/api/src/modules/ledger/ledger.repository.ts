import type { pageQuerySchema } from "@fesvebi/shared/pagination";
import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import { newestFirst } from "../../common/pagination";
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

const WITH_CORRECTIONS = {
  relatedEntries: { where: { type: "CORRECTION" } },
} satisfies Prisma.LedgerEntryInclude;
type CorrectedEntry = Prisma.LedgerEntryGetPayload<{ include: typeof WITH_CORRECTIONS }>;

const LISTED = {
  ...WITH_CORRECTIONS,
  pledge: { select: { referenceCode: true } },
  relatedEntry: { select: { pledge: { select: { referenceCode: true } } } },
} satisfies Prisma.LedgerEntryInclude;

/** What an entry is worth together with its corrections. */
export function correctedAmountOf({ amountTetri, relatedEntries }: CorrectedEntry): bigint {
  return relatedEntries.reduce((sum, correction) => sum + correction.amountTetri, amountTetri);
}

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
  async findByIdempotencyKey(
    db: Prisma.TransactionClient,
    idempotencyKey: string,
  ): Promise<LedgerEntry[]> {
    const entries = await db.ledgerEntry.findMany({
      where: {
        OR: [{ idempotencyKey }, { idempotencyKey: { startsWith: `${idempotencyKey}:` } }],
      },
    });
    // Not in the query: as text, `<key>:10` comes before `<key>:2`.
    const placeOf = (entry: LedgerEntry) => Number(entry.idempotencyKey.split(":")[1] ?? 1);
    return entries.sort((a, b) => placeOf(a) - placeOf(b));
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
      include: WITH_CORRECTIONS,
    });
    const sums = new Map<string, bigint>();
    for (const donation of donations) {
      const { pledgeId } = donation;
      if (!pledgeId) continue;
      sums.set(pledgeId, (sums.get(pledgeId) ?? 0n) + correctedAmountOf(donation));
    }
    return sums;
  }

  findWithCorrections(db: Prisma.TransactionClient, id: string): Promise<CorrectedEntry> {
    return db.ledgerEntry.findUniqueOrThrow({ where: { id }, include: WITH_CORRECTIONS });
  }

  /** The newest entry first, and one more than the page has. */
  findPage(db: Prisma.TransactionClient, roundId: string, page: z.infer<typeof pageQuerySchema>) {
    return db.ledgerEntry.findMany({
      where: { roundId },
      include: LISTED,
      ...newestFirst(page),
      orderBy: [{ recordedAt: "desc" }, { id: "desc" }],
    });
  }
}
