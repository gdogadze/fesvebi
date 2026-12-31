import { randomUUID } from "node:crypto";
import { isOperationAllowed } from "@fesvebi/shared/rounds/financial-operations";
import { ConflictException } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { countLockWaits } from "../../../test/count-lock-waits";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createUser } from "../../../test/factories/user.factory";
import { LedgerProbeModule, TestLedgerService } from "../../../test/ledger-harness";
import type { NewLedgerEntry } from "./ledger.repository";
import type { LedgerOperation, LedgerRequest } from "./ledger.service";

let test: TestApp;
let ledger: TestLedgerService;
let actorId: string;
let programId: string;
let roundId: string;

beforeAll(async () => {
  test = await createTestApp({}, [LedgerProbeModule]);
  ledger = test.app.get(TestLedgerService);
  actorId = (await createUser(test.prisma)).id;
});

beforeEach(async () => {
  const school = await createSchool(test.prisma);
  programId = (await createProgram(test.prisma, { schoolId: school.id })).id;
  roundId = (await createRound(test.prisma, { programId })).id;
});

afterAll(() => test.app.close());

function requestOf(overrides: Partial<LedgerRequest> = {}): LedgerRequest {
  return {
    roundId,
    idempotencyKey: randomUUID(),
    context: { actorId, action: "ledger.probe", ip: "203.0.113.7" },
    ...overrides,
  };
}

function entryOf(amountTetri: bigint, overrides: Partial<NewLedgerEntry> = {}): NewLedgerEntry {
  return {
    type: amountTetri < 0n ? "DISBURSEMENT" : "DONATION_CONFIRMED",
    origin: "NEW",
    amountTetri,
    occurredAt: new Date("2027-01-15T00:00:00Z"),
    ...overrides,
  };
}

const writing =
  (...entries: [NewLedgerEntry, ...NewLedgerEntry[]]): LedgerOperation =>
  () =>
    Promise.resolve(entries);

const write = (...entries: [NewLedgerEntry, ...NewLedgerEntry[]]) =>
  ledger.operate(requestOf(), writing(...entries));

const stored = (id = roundId) => test.prisma.ledgerEntry.findMany({ where: { roundId: id } });
const auditOf = (entityId: string) => test.prisma.auditLog.findMany({ where: { entityId } });
const refusedWith = (code: string) => expect.objectContaining({ response: { code } }) as Error;

describe("the table", () => {
  it.each([
    ["UPDATE", `UPDATE "ledger_entry" SET "amountTetri" = 1`],
    ["DELETE", `DELETE FROM "ledger_entry"`],
    ["TRUNCATE", `TRUNCATE "ledger_entry"`],
  ])("rejects %s", async (operation, sql) => {
    const entries = await write(entryOf(500n));

    await expect(test.prisma.$executeRawUnsafe(sql)).rejects.toThrow(
      `ledger_entry is append-only: ${operation} is forbidden`,
    );

    expect(await stored()).toEqual(entries);
  });

  it("rejects an entry without an amount", async () => {
    await expect(
      test.prisma.$executeRawUnsafe(
        `INSERT INTO "ledger_entry"
           ("id", "roundId", "type", "origin", "amountTetri", "idempotencyKey", "occurredAt", "createdById")
         VALUES (gen_random_uuid(), $1, 'FEE', 'NEW', 0, gen_random_uuid(), now(), $2)`,
        roundId,
        actorId,
      ),
    ).rejects.toThrow("ledger_entry_amountTetri_not_zero");

    expect(await stored()).toEqual([]);
  });

  // Prisma does not know the operator class, so a new migration could lose it unnoticed.
  it("has an index for the beginning of a key", async () => {
    const [index] = await test.prisma.$queryRaw<{ indexdef: string }[]>`
      SELECT "indexdef" FROM "pg_indexes"
      WHERE "indexname" = 'ledger_entry_idempotencyKey_prefix_idx'`;

    expect(index?.indexdef).toContain('("idempotencyKey" text_pattern_ops)');
  });

  it("rejects a change through Prisma too", async () => {
    const [entry] = await write(entryOf(500n));
    const where = { id: entry?.id };

    await expect(
      test.prisma.ledgerEntry.updateMany({ where, data: { note: "changed" } }),
    ).rejects.toThrow("append-only");
    await expect(test.prisma.ledgerEntry.deleteMany({ where })).rejects.toThrow("append-only");
  });
});

describe("an operation", () => {
  it("writes its entries, their author and one audit entry for each", async () => {
    const request = requestOf();
    const { id: pledgeId } = await createPledge(test.prisma, { roundId });
    const [first, second] = await ledger.operate(
      request,
      writing(entryOf(500n, { pledgeId, note: "TEST-NOTE" }), entryOf(-200n)),
    );

    expect(first).toMatchObject({
      roundId,
      type: "DONATION_CONFIRMED",
      origin: "NEW",
      amountTetri: 500n,
      idempotencyKey: request.idempotencyKey,
      createdById: actorId,
      note: "TEST-NOTE",
    });
    expect(second).toMatchObject({
      amountTetri: -200n,
      idempotencyKey: `${request.idempotencyKey}:2`,
    });
    const audit = await auditOf(first?.id ?? "");
    expect(audit).toMatchObject([
      {
        actorId,
        action: "ledger.probe",
        entityType: "ledger_entry",
        ip: "203.0.113.7",
        before: null,
        // Money is text in JSON.
        after: { roundId, amountTetri: "500", pledgeId },
      },
    ]);
    expect(JSON.stringify(audit)).not.toContain("TEST-NOTE");
    expect(await auditOf(second?.id ?? "")).toHaveLength(1);
  });

  it("is not found without its round", async () => {
    await expect(
      ledger.operate(requestOf({ roundId: "missing" }), writing(entryOf(1n))),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("gives a repeated request its entries in the order in which it wrote them", async () => {
    const request = requestOf();
    const amounts = Array.from({ length: 11 }, (_, index) => entryOf(BigInt(index + 1)));
    const [first, ...rest] = amounts;
    if (!first) throw new Error("There are no entries");
    const written = await ledger.operate(request, writing(first, ...rest));

    expect(await ledger.operate(request, writing(first))).toEqual(written);
  });

  it("decides by the status of the locked round", async () => {
    const disburse: LedgerOperation = (_tx, round) => {
      if (!isOperationAllowed("disburse", round.status)) {
        throw new ConflictException({ code: "PROBE_NOT_ALLOWED" });
      }
      return Promise.resolve([entryOf(100n)]);
    };

    await expect(ledger.operate(requestOf(), disburse)).rejects.toEqual(
      refusedWith("PROBE_NOT_ALLOWED"),
    );
    expect(await stored()).toEqual([]);

    await test.prisma.round.update({ where: { id: roundId }, data: { status: "DISBURSING" } });
    expect(await ledger.operate(requestOf(), disburse)).toHaveLength(1);
  });

  it("emits its events once, after the commit", async () => {
    const event = { name: "ledger.probed" };
    let visible = Promise.resolve<unknown[]>([]);
    test.app.get(EventEmitter2).once(event.name, () => void (visible = stored()));
    const emit = vi.spyOn(test.app.get(EventEmitter2), "emit");
    const operation: LedgerOperation = (_tx, _round, emitAfterCommit) => {
      emitAfterCommit(event);
      expect(emit).not.toHaveBeenCalled();
      return Promise.resolve([entryOf(100n)]);
    };
    const request = requestOf();

    await ledger.operate(request, operation);
    // A listener on another connection sees the entry, so it is committed.
    expect(await visible).toHaveLength(1);
    await ledger.operate(request, operation);

    expect(emit).toHaveBeenCalledExactlyOnceWith(event.name, event);
    emit.mockRestore();
  });
});

describe("a balance below zero", () => {
  it("rolls back everything the operation did", async () => {
    await write(entryOf(100n));
    const before = await stored();
    const audits = await test.prisma.auditLog.count();
    const emit = vi.spyOn(test.app.get(EventEmitter2), "emit");

    const operation = ledger.operate(requestOf(), async (tx, round, emitAfterCommit) => {
      await tx.round.update({ where: { id: round.id }, data: { reviewNote: "changed" } });
      emitAfterCommit({ name: "ledger.probed" });
      return [entryOf(-101n)];
    });
    const error: unknown = await operation.catch((reason: unknown) => reason);

    expect(error).toMatchObject({ status: 409, response: { code: "LEDGER_NEGATIVE_BALANCE" } });
    expect(() => JSON.stringify(error)).not.toThrow();
    expect(await stored()).toEqual(before);
    expect(await test.prisma.auditLog.count()).toBe(audits);
    expect((await test.prisma.round.findUniqueOrThrow({ where: { id: roundId } })).reviewNote).toBe(
      null,
    );
    expect(emit).not.toHaveBeenCalled();
    emit.mockRestore();
  });

  it("is refused for each origin, even if the other one has enough", async () => {
    await write(entryOf(1000n));

    await expect(write(entryOf(-1n, { origin: "CARRIED" }))).rejects.toEqual(
      refusedWith("LEDGER_NEGATIVE_BALANCE"),
    );
  });

  it("is refused to the second of two operations that together take too much", async () => {
    await write(entryOf(100n));
    const second = vi.fn(writing(entryOf(-60n)));
    let secondResult: Promise<unknown> = Promise.resolve();

    await ledger.operate(requestOf(), async () => {
      secondResult = ledger.operate(requestOf(), second).catch((error: unknown) => error);
      await vi.waitFor(async () =>
        expect((await countLockWaits(test.prisma)) > 0 || second.mock.calls.length > 0).toBe(true),
      );
      expect(second).not.toHaveBeenCalled();
      return [entryOf(-60n)];
    });

    expect(await secondResult).toEqual(refusedWith("LEDGER_NEGATIVE_BALANCE"));
    expect(second).toHaveBeenCalledOnce();
    expect((await ledger.getBalances(roundId)).NEW).toBe(40n);
  });
});

describe("a repeated key", () => {
  it("returns the entries of the first request without running the operation again", async () => {
    const request = requestOf();
    const first = await ledger.operate(request, writing(entryOf(100n), entryOf(-30n)));
    const again = vi.fn<LedgerOperation>();

    expect(await ledger.operate(request, again)).toEqual(first);

    expect(again).not.toHaveBeenCalled();
    expect(await stored()).toHaveLength(2);
    expect(await auditOf(first[0]?.id ?? "")).toHaveLength(1);
  });

  it("creates one entry when the requests come at the same time", async () => {
    const request = requestOf();

    const results = await Promise.all(
      Array.from({ length: 5 }, () => ledger.operate(request, writing(entryOf(100n)))),
    );

    expect(await stored()).toHaveLength(1);
    for (const result of results) expect(result).toEqual(results[0]);
  });

  it("can be used again after the operation failed", async () => {
    const request = requestOf();
    await expect(ledger.operate(request, writing(entryOf(-1n)))).rejects.toThrow();

    expect(await ledger.operate(request, writing(entryOf(1n)))).toHaveLength(1);
  });

  it("is refused for another round and does not show the entries of the first one", async () => {
    const other = await createRound(test.prisma, { programId, number: 2 });
    const { idempotencyKey } = requestOf();
    await ledger.operate(requestOf({ idempotencyKey }), writing(entryOf(100n)));

    await expect(
      ledger.operate(requestOf({ idempotencyKey, roundId: other.id }), writing(entryOf(100n))),
    ).rejects.toEqual(refusedWith("IDEMPOTENCY_KEY_REUSED"));
    expect(await stored(other.id)).toEqual([]);
  });

  it("is refused for another round also when both requests come at the same time", async () => {
    const other = await createRound(test.prisma, { programId, number: 2 });
    const { idempotencyKey } = requestOf();
    let arrived = 0;
    let open = () => {};
    const bothChecked = new Promise<void>((resolve) => (open = resolve));
    // Both have found the key free before either of them writes.
    const operation: LedgerOperation = async () => {
      arrived += 1;
      if (arrived === 2) open();
      await bothChecked;
      return [entryOf(100n)];
    };

    const results = await Promise.allSettled(
      [roundId, other.id].map((id) =>
        ledger.operate(requestOf({ idempotencyKey, roundId: id }), operation),
      ),
    );

    expect(results.find(({ status }) => status === "rejected")).toMatchObject({
      reason: refusedWith("IDEMPOTENCY_KEY_REUSED"),
    });
    expect([...(await stored()), ...(await stored(other.id))]).toHaveLength(1);
  });

  it("does not hide a unique violation of the operation itself", async () => {
    const duplicate = ledger.operate(requestOf(), async (tx) => {
      await createRound(tx, { programId, number: 1 });
      return [entryOf(100n)];
    });

    await expect(duplicate).rejects.toMatchObject({ code: "P2002" });
    expect(await stored()).toEqual([]);
  });
});

it("never carries carried money over again", async () => {
  await write(entryOf(100n, { type: "CARRYOVER_IN", origin: "CARRIED" }));

  await expect(write(entryOf(-100n, { type: "CARRYOVER_OUT", origin: "CARRIED" }))).rejects.toThrow(
    "Carried money cannot be carried over again",
  );

  expect(await stored()).toHaveLength(1);
});

describe("balances", () => {
  it("are zero without entries", async () => {
    expect(await ledger.getBalances(roundId)).toEqual({ NEW: 0n, CARRIED: 0n, available: 0n });
    expect(await ledger.getConfirmedDonations(roundId)).toBe(0n);
  });

  it("add up the entries of the round by origin, exactly", async () => {
    const other = await createRound(test.prisma, { programId, number: 2 });
    const large = 2n ** 53n + 1n;
    await ledger.operate(requestOf({ roundId: other.id }), writing(entryOf(7n)));
    await write(entryOf(large), entryOf(-1n, { type: "FEE" }));
    await write(entryOf(300n, { type: "CARRYOVER_IN", origin: "CARRIED" }));

    expect(await ledger.getBalances(roundId)).toEqual({
      NEW: large - 1n,
      CARRIED: 300n,
      available: large + 299n,
    });
  });
});

describe("confirmed donations", () => {
  it("include their own corrections and nothing else", async () => {
    const [donation] = await write(entryOf(1000n));
    const [fee] = await write(entryOf(-100n, { type: "FEE" }));
    await write(entryOf(-300n, { type: "CORRECTION", relatedEntryId: donation?.id }));
    await write(entryOf(50n, { type: "CORRECTION", relatedEntryId: fee?.id }));
    await write(entryOf(400n, { type: "CARRYOVER_IN", origin: "CARRIED" }));
    await write(entryOf(-200n));

    expect(await ledger.getConfirmedDonations(roundId)).toBe(700n);
  });
});
