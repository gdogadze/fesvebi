import { randomUUID } from "node:crypto";
import { HttpException, Module } from "@nestjs/common";
import * as fc from "fast-check";
import { expect } from "vitest";
import type { LedgerEntry } from "../src/generated/prisma/client";
import type { FundOrigin } from "../src/generated/prisma/enums";
import { AuditModule } from "../src/modules/audit/audit.module";
import { LedgerModule } from "../src/modules/ledger/ledger.module";
import { LedgerRepository, type NewLedgerEntry } from "../src/modules/ledger/ledger.repository";
import {
  type LedgerOperation,
  type LedgerRequest,
  LedgerService,
} from "../src/modules/ledger/ledger.service";
import type { TestApp } from "./create-test-app";

/** Opens the shared steps of the operations to tests. */
export class TestLedgerService extends LedgerService {
  operate(request: LedgerRequest, operation: LedgerOperation): Promise<LedgerEntry[]> {
    return this.runOperation(request, operation);
  }
}

@Module({ imports: [AuditModule, LedgerModule], providers: [LedgerRepository, TestLedgerService] })
export class LedgerProbeModule {}

/** The real side of a property test: one round in the database. */
export interface RealLedger {
  test: TestApp;
  service: TestLedgerService;
  roundId: string;
  actorId: string;
  /** The IDs of the pledges of the round that a command can confirm. */
  pledgeIds: readonly string[];
}

/** An entry of the model. The key finds the same entry in the database. */
interface ModelEntry {
  key: string;
  entry: NewLedgerEntry;
}

/** A request to correct the entry with this key. */
export interface ModelCorrection {
  target: string;
  amountTetri: bigint;
  /** What the operator saw. */
  correctedTetri: bigint;
}

/** The oracle: what the ledger has to contain, computed without the database. */
export class LedgerModel {
  private readonly keys = new Map<number, string>();
  private readonly requests = new Map<string, readonly NewLedgerEntry[]>();
  /** The confirmed pledges, by their place in the round, with the transfer of each. */
  readonly confirmed = new Map<number, string>();

  /** Which pledge each request confirmed, by its key. */
  readonly confirmedBy = new Map<string, number>();
  /** The corrections that were tried, by the key of the request. A repeat sends the same one. */
  readonly corrections = new Map<string, ModelCorrection>();

  /** Commands with the same slot send the same key. */
  keyOf(slot: number): string {
    const key = this.keys.get(slot) ?? randomUUID();
    this.keys.set(slot, key);
    return key;
  }

  written(key: string): readonly NewLedgerEntry[] | undefined {
    return this.requests.get(key);
  }

  write(key: string, entries: readonly NewLedgerEntry[]): void {
    this.requests.set(key, entries);
  }

  get entries(): NewLedgerEntry[] {
    return [...this.requests.values()].flat();
  }

  /** The entries in the order in which they were written. */
  get keyedEntries(): ModelEntry[] {
    return [...this.requests].flatMap(([key, entries]) =>
      entries.map((entry, index) => ({ key: index === 0 ? key : `${key}:${index + 1}`, entry })),
    );
  }

  /** What the entry with this key is worth with the corrections that were written. */
  corrected({ key, entry }: ModelEntry): bigint {
    const written = [...this.corrections].filter(
      ([request, { target }]) => target === key && this.requests.has(request),
    );
    return written.reduce((total, [, { amountTetri }]) => total + amountTetri, entry.amountTetri);
  }

  get donations(): bigint {
    return this.keyedEntries
      .filter(({ entry }) => entry.type === "DONATION_CONFIRMED")
      .reduce((total, entry) => total + this.corrected(entry), 0n);
  }

  balance(origin: FundOrigin, extra: readonly NewLedgerEntry[] = []): bigint {
    return sum([...this.entries, ...extra].filter((entry) => entry.origin === origin));
  }
}

/** What an operation has to do: write these entries, or fail with this code or message. */
export type Outcome = { entries: readonly NewLedgerEntry[] } | { refusal: string };

/**
 * One request in a random sequence. A ticket that adds an operation adds a subclass: `expected`
 * says by the rules what has to happen, and `execute` calls the service. Repeated keys, refused
 * operations and the invariants of §7.5 are then checked after every step.
 */
export abstract class LedgerCommand implements fc.AsyncCommand<LedgerModel, RealLedger> {
  constructor(protected readonly slot: number) {}

  protected abstract expected(model: LedgerModel): Outcome;
  protected abstract execute(
    real: RealLedger,
    idempotencyKey: string,
    model: LedgerModel,
  ): Promise<unknown>;
  abstract toString(): string;

  /** Whether the command makes sense now. Otherwise the sequence goes on without it. */
  check: (model: Readonly<LedgerModel>) => boolean = () => true;

  async run(model: LedgerModel, real: RealLedger): Promise<void> {
    const key = model.keyOf(this.slot);
    const outcome = model.written(key) ? undefined : this.expected(model);
    if (outcome && "refusal" in outcome) {
      expect(await refusalOf(this.execute(real, key, model))).toBe(outcome.refusal);
    } else {
      await this.execute(real, key, model);
      if (outcome) model.write(key, outcome.entries);
    }
    await expectInvariants(model, real);
  }
}

/** The outcome of entries that follow every rule but may take too much. */
export function unlessNegative(model: LedgerModel, entries: readonly NewLedgerEntry[]): Outcome {
  const isNegative = (["NEW", "CARRIED"] as const).some((o) => model.balance(o, entries) < 0n);
  return isNegative ? { refusal: "LEDGER_NEGATIVE_BALANCE" } : { entries };
}

/** Runs random sequences of commands, each on its own round. */
export async function assertLedgerProperties(
  commands: fc.Arbitrary<LedgerCommand>[],
  createLedger: () => Promise<RealLedger>,
): Promise<void> {
  await fc.assert(
    fc.asyncProperty(fc.commands(commands, { maxCommands: 20, size: "max" }), (sequence) =>
      fc.asyncModelRun(
        async () => ({ model: new LedgerModel(), real: await createLedger() }),
        sequence,
      ),
    ),
    { numRuns: 40 },
  );
}

async function expectInvariants(model: LedgerModel, real: RealLedger) {
  const { test, service, roundId, pledgeIds } = real;
  const stored = await test.prisma.ledgerEntry.findMany({ where: { roundId } });
  // The same entries and no others: a repeat adds none, and a refused operation changes nothing.
  expect(stored.map(summary).sort()).toEqual(model.entries.map(summary).sort());

  const balances = await service.getBalances(roundId);
  expect(balances.NEW).toBe(model.balance("NEW"));
  expect(balances.CARRIED).toBe(model.balance("CARRIED"));
  expect(balances.NEW >= 0n && balances.CARRIED >= 0n).toBe(true);
  expect(balances.NEW + balances.CARRIED).toBe(sum(stored));

  expect(await service.getConfirmedDonations(roundId)).toBe(model.donations);

  const carriedTwice = stored.filter((e) => e.type === "CARRYOVER_OUT" && e.origin === "CARRIED");
  expect(carriedTwice).toEqual([]);

  const byId = new Map(stored.map((entry) => [entry.id, entry]));
  const corrected = new Map(stored.map(({ id, amountTetri }) => [id, amountTetri]));
  for (const { relatedEntryId, origin, amountTetri } of stored) {
    if (!relatedEntryId) continue;
    expect(origin).toBe(byId.get(relatedEntryId)?.origin);
    corrected.set(relatedEntryId, (corrected.get(relatedEntryId) ?? 0n) + amountTetri);
  }
  for (const { id, amountTetri } of stored) {
    const total = corrected.get(id) ?? 0n;
    expect(total === 0n || total > 0n === amountTetri > 0n).toBe(true);
  }

  const ofPledges = stored.filter(({ pledgeId }) => pledgeId !== null);
  const notReversed = ofPledges.filter(({ id }) => corrected.get(id) !== 0n);
  const confirmedIds = [...model.confirmed.keys()].map((index) => pledgeIds[index]).sort();
  // One entry that counts for each confirmed pledge, always of new money.
  expect(notReversed.map(({ pledgeId }) => pledgeId).sort()).toEqual(confirmedIds);
  expect(ofPledges.every((e) => e.type === "DONATION_CONFIRMED" && e.origin === "NEW")).toBe(true);
  const pledges = await test.prisma.pledge.findMany({ where: { roundId, status: "CONFIRMED" } });
  expect(pledges.map(({ id }) => id).sort()).toEqual(confirmedIds);
  const transfers = await test.prisma.bankConfirmation.findMany({
    where: { roundId, reversedAt: null },
  });
  expect(transfers.map(({ bankTransactionRef }) => bankTransactionRef).sort()).toEqual(
    [...model.confirmed.values()].sort(),
  );
}

function summary({ type, origin, amountTetri }: NewLedgerEntry): string {
  return `${type} ${origin} ${amountTetri}`;
}

function sum(entries: readonly Pick<NewLedgerEntry, "amountTetri">[]): bigint {
  return entries.reduce((total, { amountTetri }) => total + amountTetri, 0n);
}

/** The code of a domain error, or the message of any other. */
async function refusalOf(operation: Promise<unknown>): Promise<string> {
  try {
    await operation;
  } catch (error) {
    if (error instanceof HttpException) return (error.getResponse() as { code: string }).code;
    return (error as Error).message;
  }
  return "not refused";
}
