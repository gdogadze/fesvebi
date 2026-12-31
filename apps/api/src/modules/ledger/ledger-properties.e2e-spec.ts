import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import * as fc from "fast-check";
import { afterAll, beforeAll, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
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

interface Transfer {
  receivedTetri: bigint;
  bankDate: string;
  bankTransactionRef: string;
}

const ENDS_ON = "2027-01-20";
/** The pledges of a round: one expires before the end of the fundraising, the others after it. */
const EXPIRES_ON = ["2027-01-15", "2027-01-25", "2027-01-25"];

class ConfirmDonation extends LedgerCommand {
  constructor(
    slot: number,
    /** The place of the pledge in the round. */
    private readonly pledge: number,
    private readonly transfer: Transfer,
  ) {
    super(slot);
  }

  protected expected(model: LedgerModel): Outcome {
    const { confirmed } = model;
    const { receivedTetri, bankDate, bankTransactionRef } = this.transfer;
    if (bankDate > ENDS_ON) return { refusal: "BANK_DATE_AFTER_FUNDRAISING_END" };
    if (confirmed.has(this.pledge)) return { refusal: "PLEDGE_NOT_CONFIRMABLE" };
    if (bankDate > (EXPIRES_ON[this.pledge] ?? "")) {
      return { refusal: "BANK_DATE_AFTER_PLEDGE_EXPIRY" };
    }
    if ([...confirmed.values()].includes(bankTransactionRef)) {
      return { refusal: "BANK_TRANSACTION_ALREADY_CONFIRMED" };
    }
    // `run` fails unless the service now does the same.
    confirmed.set(this.pledge, bankTransactionRef);
    model.confirmedBy.set(model.keyOf(this.slot), this.pledge);
    const occurredAt = firstDayCodec.decode(bankDate);
    return {
      entries: [
        { type: "DONATION_CONFIRMED", origin: "NEW", amountTetri: receivedTetri, occurredAt },
      ],
    };
  }

  protected execute(real: RealLedger, idempotencyKey: string): Promise<unknown> {
    return real.service.confirmDonation(requestOf(real, idempotencyKey), {
      ...this.transfer,
      pledgeId: real.pledgeIds[this.pledge] ?? "",
      bankDate: firstDayCodec.decode(this.transfer.bankDate),
    });
  }

  toString(): string {
    const { receivedTetri, bankDate, bankTransactionRef } = this.transfer;
    return `confirm#${this.slot}[${this.pledge} ${receivedTetri} ${bankDate} ${bankTransactionRef}]`;
  }
}

class CorrectEntry extends LedgerCommand {
  constructor(
    slot: number,
    /** Counts the entries of the round from the first one, and begins again after the last. */
    private readonly place: number,
    /** `all` takes the whole entry back. */
    private readonly change: bigint | "all",
    /** Another correction came after the operator had looked at the entry. */
    private readonly isLate: boolean,
  ) {
    super(slot);
  }

  override check = ({ entries }: Readonly<LedgerModel>) => entries.length > 0;

  protected expected(model: LedgerModel): Outcome {
    const target = model.keyedEntries[this.place % model.entries.length];
    if (!target) throw new Error("There is nothing to correct");
    const { key, entry: original } = target;
    const current = model.corrected(target);
    const amountTetri = this.change === "all" ? -current : this.change;
    const correctedTetri = this.isLate ? current + 1n : current;
    model.corrections.set(model.keyOf(this.slot), { target: key, amountTetri, correctedTetri });

    if (original.type === "CORRECTION") return { refusal: "LEDGER_ENTRY_IS_CORRECTION" };
    if (current === 0n) return { refusal: "LEDGER_ENTRY_REVERSED" };
    if (this.isLate) return { refusal: "LEDGER_ENTRY_CHANGED" };
    const corrected = current + amountTetri;
    if (corrected !== 0n && corrected > 0n !== original.amountTetri > 0n) {
      return { refusal: "CORRECTION_CHANGES_SIGN" };
    }
    const { origin } = original;
    const outcome = unlessNegative(model, [
      { type: "CORRECTION", origin, amountTetri, occurredAt: OCCURRED_AT },
    ]);
    if ("entries" in outcome && corrected === 0n) freePledge(model, key);
    return outcome;
  }

  protected async execute(real: RealLedger, idempotencyKey: string, model: LedgerModel) {
    const { target, amountTetri, correctedTetri } = model.corrections.get(idempotencyKey) ?? {};
    const entry = await real.test.prisma.ledgerEntry.findUniqueOrThrow({
      where: { idempotencyKey: target },
    });
    await real.service.correct(requestOf(real, idempotencyKey), {
      entryId: entry.id,
      amountTetri: amountTetri ?? 0n,
      correctedTetri: correctedTetri ?? 0n,
      reason: "TEST-REASON",
    });
  }

  toString(): string {
    return `correct#${this.slot}[${this.place} ${this.change}${this.isLate ? " late" : ""}]`;
  }
}

/** The pledge that the request with this key confirmed waits for a transfer again. */
function freePledge(model: LedgerModel, key: string): void {
  const pledge = model.confirmedBy.get(key);
  if (pledge !== undefined) model.confirmed.delete(pledge);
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
    // The table refuses 0.
    { weight: 9, arbitrary: fc.bigInt({ min: -300n, max: 500n }).filter((tetri) => tetri !== 0n) },
    // More than a `number` can hold exactly.
    { weight: 1, arbitrary: fc.bigInt({ min: 2n ** 53n, max: 2n ** 55n }) },
  ),
  occurredAt: fc.constant(OCCURRED_AT),
});
const entries = fc
  .tuple(entry, fc.array(entry, { maxLength: 2 }))
  .map(([first, rest]): Entries => [first, ...rest]);
const transfer = fc.record({
  receivedTetri: fc.bigInt({ min: 1n, max: 500n }),
  bankDate: fc.constantFrom("2027-01-15", "2027-01-16", "2027-01-20", "2027-01-21"),
  // As few as the pledges, so that they repeat too.
  bankTransactionRef: fc.constantFrom("TEST-TX-1", "TEST-TX-2", "TEST-TX-3"),
});
/** A key repeats only for the same pledge. With another one it is refused, not a retry. */
const confirmSlot = (pledge: number, key: number) => 100 + 10 * pledge + key;
const change = fc.oneof(
  fc.constant("all" as const),
  fc.bigInt({ min: -500n, max: 500n }).filter((amount) => amount !== 0n),
);
const isLate = fc.oneof(
  { weight: 4, arbitrary: fc.constant(false) },
  { weight: 1, arbitrary: fc.constant(true) },
);

let test: TestApp;
let schoolId: string;
let programId: string;
let actorId: string;
let rounds = 0;

beforeAll(async () => {
  test = await createTestApp({}, [LedgerProbeModule]);
  schoolId = (await createSchool(test.prisma)).id;
  programId = (await createProgram(test.prisma, { schoolId })).id;
  actorId = (await createUser(test.prisma)).id;
});

afterAll(() => test.app.close());

async function createLedger(): Promise<RealLedger> {
  rounds += 1;
  // Its own recipient, because a transfer is confirmed once for all rounds of a recipient.
  const { id: recipientId } = await createRecipient(test.prisma, { schoolId });
  const { id: roundId } = await createRound(test.prisma, {
    programId,
    number: rounds,
    recipientId,
    status: "FUNDRAISING",
    fundraisingEndsAt: lastDayCodec.decode(ENDS_ON),
  });
  const pledges = await Promise.all(
    EXPIRES_ON.map((day) =>
      createPledge(test.prisma, { roundId, expiresAt: lastDayCodec.decode(day) }),
    ),
  );
  const pledgeIds = pledges.map(({ id }) => id);
  return { test, service: test.app.get(TestLedgerService), roundId, actorId, pledgeIds };
}

it("keeps the invariants of the ledger in any sequence of operations", async () => {
  await assertLedgerProperties(
    [
      fc.tuple(slot, entries).map(([key, list]) => new WriteEntries(key, list)),
      slot.map((key) => new FailInsideOperation(key)),
      fc
        .tuple(fc.nat({ max: EXPIRES_ON.length - 1 }), fc.nat({ max: 2 }), transfer)
        .map(([pledge, key, sent]) => new ConfirmDonation(confirmSlot(pledge, key), pledge, sent)),
      fc
        .tuple(fc.integer({ min: 200, max: 205 }), fc.nat({ max: 20 }), change, isLate)
        .map(([key, place, amount, late]) => new CorrectEntry(key, place, amount, late)),
    ],
    createLedger,
  );
}, 120_000);
