import { randomUUID } from "node:crypto";
import { HttpException, Module } from "@nestjs/common";
import * as fc from "fast-check";
import { expect } from "vitest";
import type { LedgerEntry } from "../src/generated/prisma/client";
import type { FundOrigin } from "../src/generated/prisma/enums";
import { AuditModule } from "../src/modules/audit/audit.module";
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

@Module({ imports: [AuditModule], providers: [LedgerRepository, TestLedgerService] })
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

/** The oracle: what the ledger has to contain, computed without the database. */
export class LedgerModel {
  private readonly keys = new Map<number, string>();
  private readonly requests = new Map<string, readonly NewLedgerEntry[]>();
  /** The confirmed pledges, by their place in the round, with the transfer of each. */
  readonly confirmed = new Map<number, string>();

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
  protected abstract execute(real: RealLedger, idempotencyKey: string): Promise<unknown>;
  abstract toString(): string;

  check(): boolean {
    return true;
  }

  async run(model: LedgerModel, real: RealLedger): Promise<void> {
    const key = model.keyOf(this.slot);
    const outcome = model.written(key) ? undefined : this.expected(model);
    if (outcome && "refusal" in outcome) {
      expect(await refusalOf(this.execute(real, key))).toBe(outcome.refusal);
    } else {
      await this.execute(real, key);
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

  const carriedTwice = stored.filter((e) => e.type === "CARRYOVER_OUT" && e.origin === "CARRIED");
  expect(carriedTwice).toEqual([]);

  const ofPledges = stored.filter(({ pledgeId }) => pledgeId !== null);
  const confirmedIds = [...model.confirmed.keys()].map((index) => pledgeIds[index]).sort();
  // One entry for each confirmed pledge, always of new money.
  expect(ofPledges.map(({ pledgeId }) => pledgeId).sort()).toEqual(confirmedIds);
  expect(ofPledges.every((e) => e.type === "DONATION_CONFIRMED" && e.origin === "NEW")).toBe(true);
  const pledges = await test.prisma.pledge.findMany({ where: { roundId, status: "CONFIRMED" } });
  expect(pledges.map(({ id }) => id).sort()).toEqual(confirmedIds);
  const transfers = await test.prisma.bankConfirmation.findMany({ where: { roundId } });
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
