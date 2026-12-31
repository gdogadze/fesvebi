import * as fc from "fast-check";
import { afterAll, beforeAll, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createProgram } from "../../../test/factories/program.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createUser } from "../../../test/factories/user.factory";
import {
  assertLedgerProperties,
  LedgerCommand,
  type LedgerModel,
  LedgerProbeModule,
  type Outcome,
  type RealLedger,
  TestLedgerService,
  unlessNegative,
} from "../../../test/ledger-harness";
import { FundOrigin, LedgerType } from "../../generated/prisma/enums";
import type { NewLedgerEntry } from "./ledger.repository";

const OCCURRED_AT = new Date("2027-01-15T00:00:00Z");
const SECOND_CARRYOVER = "Carried money cannot be carried over again";
const HOOK_FAILURE = "refused by the operation";

type Entries = [NewLedgerEntry, ...NewLedgerEntry[]];

/** Any entries, also ones that no real operation would write: the core has to hold on its own. */
class WriteEntries extends LedgerCommand {
  constructor(
    slot: number,
    protected readonly entries: Entries,
  ) {
    super(slot);
  }

  protected expected(model: LedgerModel): Outcome {
    const carriesTwice = this.entries.some(
      ({ type, origin }) => type === "CARRYOVER_OUT" && origin === "CARRIED",
    );
    return carriesTwice ? { refusal: SECOND_CARRYOVER } : unlessNegative(model, this.entries);
  }

  protected execute(real: RealLedger, idempotencyKey: string): Promise<unknown> {
    return real.service.operate(requestOf(real, idempotencyKey), () =>
      Promise.resolve(this.entries),
    );
  }

  toString(): string {
    const entries = this.entries.map((e) => `${e.type} ${e.origin} ${e.amountTetri}`);
    return `write#${this.slot}[${entries.join(", ")}]`;
  }
}

class FailInsideOperation extends LedgerCommand {
  protected expected(): Outcome {
    return { refusal: HOOK_FAILURE };
  }

  protected execute(real: RealLedger, idempotencyKey: string): Promise<unknown> {
    return real.service.operate(requestOf(real, idempotencyKey), () =>
      Promise.reject(new Error(HOOK_FAILURE)),
    );
  }

  toString(): string {
    return `fail#${this.slot}`;
  }
}

function requestOf({ roundId, actorId }: RealLedger, idempotencyKey: string) {
  return { roundId, idempotencyKey, context: { actorId, action: "ledger.probe" as const } };
}

// Few slots, so that keys repeat often.
const slot = fc.nat({ max: 11 });
const entry = fc.record({
  type: fc.constantFrom(...Object.values(LedgerType)),
  origin: fc.constantFrom(...Object.values(FundOrigin)),
  amountTetri: fc.oneof(
    { weight: 9, arbitrary: fc.bigInt({ min: -300n, max: 500n }) },
    // More than a `number` can hold exactly.
    { weight: 1, arbitrary: fc.bigInt({ min: 2n ** 53n, max: 2n ** 55n }) },
  ),
  occurredAt: fc.constant(OCCURRED_AT),
});
const entries = fc
  .tuple(entry, fc.array(entry, { maxLength: 2 }))
  .map(([first, rest]): Entries => [first, ...rest]);

let test: TestApp;
let programId: string;
let actorId: string;
let rounds = 0;

beforeAll(async () => {
  test = await createTestApp({}, [LedgerProbeModule]);
  const school = await createSchool(test.prisma);
  programId = (await createProgram(test.prisma, { schoolId: school.id })).id;
  actorId = (await createUser(test.prisma)).id;
});

afterAll(() => test.app.close());

async function createLedger(): Promise<RealLedger> {
  rounds += 1;
  const { id: roundId } = await createRound(test.prisma, { programId, number: rounds });
  return { test, service: test.app.get(TestLedgerService), roundId, actorId };
}

it("keeps the invariants of the ledger in any sequence of operations", async () => {
  await assertLedgerProperties(
    [
      fc.tuple(slot, entries).map(([key, list]) => new WriteEntries(key, list)),
      slot.map((key) => new FailInsideOperation(key)),
    ],
    createLedger,
  );
}, 120_000);
