import { randomInt, randomUUID } from "node:crypto";
import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import { generateReferenceCode, type PledgeStatus } from "@fesvebi/shared/pledge";
import { type RoundStatus, roundStatusSchema } from "@fesvebi/shared/rounds/status";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createBankConfirmation } from "../../../test/factories/bank-confirmation.factory";
import { createMember } from "../../../test/factories/member.factory";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { LedgerProbeModule, TestLedgerService } from "../../../test/ledger-harness";
import { sessionCookie } from "../../../test/session-cookie";
import { RevalidationService } from "../../common/revalidation/revalidation.service";
import type { Pledge, Round, School } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";

/** Days that have passed already: a bank date cannot be in the future. */
const ENDS_ON = "2026-11-15";
const DATES = {
  createdAt: new Date("2026-10-20T12:00:00.000Z"),
  /** Still 3 November in Tbilisi. */
  expiresAt: new Date("2026-11-03T12:00:00.000Z"),
};
const EXPIRY_DAY = "2026-11-03";
const DAY_AFTER_EXPIRY = "2026-11-04";
const CONFIRMABLE: RoundStatus[] = ["FUNDRAISING", "DISBURSING", "SUSPENDED", "CANCELLED"];

interface Tenant {
  school: School;
  programId: string;
  recipientId: string;
  round: Round;
}

let test: TestApp;
let own: Tenant;
let accountant: string;
let accountantId: string;

beforeAll(async () => {
  test = await createTestApp({}, [LedgerProbeModule]);
});

beforeEach(async () => {
  own = await createTenant();
  ({ cookie: accountant, userId: accountantId } = await signInAs("SCHOOL_ACCOUNTANT"));
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => test.app.close());

async function createTenant(): Promise<Tenant> {
  const school = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, { schoolId: school.id });
  const { id: recipientId } = await createRecipient(test.prisma, { schoolId: school.id });
  const round = await createRound(test.prisma, {
    programId,
    recipientId,
    status: "FUNDRAISING",
    goalTetri: 100_000n,
    fundraisingStartsAt: firstDayCodec.decode("2026-10-01"),
    fundraisingEndsAt: lastDayCodec.decode(ENDS_ON),
  });
  return { school, programId, recipientId, round };
}

async function signInAs(role: SchoolRole) {
  const { id: userId } = await createUser(test.prisma);
  const { organizationId } = own.school;
  await createMember(test.prisma, { organizationId, userId, role });
  const session = await createSession(test.prisma, {
    userId,
    activeOrganizationId: organizationId,
  });
  return { userId, cookie: await sessionCookie(session) };
}

const createOwnPledge = (overrides: Partial<Pledge> = {}) =>
  createPledge(test.prisma, {
    roundId: own.round.id,
    referenceCode: generateReferenceCode(randomInt),
    donorEmail: `donor-${randomUUID()}@example.com`,
    ...DATES,
    ...overrides,
  });
const setRound = (data: Partial<Pick<Round, "status">>) =>
  test.prisma.round.update({ where: { id: own.round.id }, data });
const suspendSchool = () =>
  test.prisma.school.update({ where: { id: own.school.id }, data: { status: "SUSPENDED" } });

const http = () => request(test.app.getHttpServer());

/** A transfer that no other test uses. */
const transferOf = (overrides: object = {}) => ({
  receivedTetri: "5000",
  bankDate: "2026-10-25",
  bankTransactionRef: `TEST-TX-${randomUUID()}`,
  ...overrides,
});

function confirm(
  { id }: Pick<Pledge, "id">,
  body: object = transferOf(),
  { key = randomUUID(), cookie = accountant }: { key?: string | null; cookie?: string } = {},
) {
  const sent = http().post(`/api/v1/school/pledges/${id}/confirm`);
  if (cookie) sent.set({ cookie });
  if (key) sent.set("Idempotency-Key", key);
  return sent.send(body);
}

const entriesOf = (roundId = own.round.id) =>
  test.prisma.ledgerEntry.findMany({ where: { roundId } });
const confirmationsOf = ({ id: pledgeId }: Pledge) =>
  test.prisma.bankConfirmation.findMany({ where: { pledgeId } });
const statusOf = async ({ id }: Pledge) =>
  (await test.prisma.pledge.findUniqueOrThrow({ where: { id } })).status;
const publicTotal = async () => {
  const response = await http().get(`/api/v1/rounds/${own.round.id}`).expect(200);
  return (response.body as { confirmedTetri: string }).confirmedTetri;
};
const sentTo = (address: string) => test.mail.sent.filter(({ to }) => to === address);

/** What L-01 gives the operator later: a change of what was received. */
async function correct(amountTetri: bigint) {
  const [entry] = await entriesOf();
  await test.app.get(TestLedgerService).operate(
    {
      roundId: own.round.id,
      idempotencyKey: randomUUID(),
      context: { actorId: accountantId, action: "ledger.probe" },
    },
    () =>
      Promise.resolve([
        {
          type: "CORRECTION",
          origin: "NEW",
          amountTetri,
          occurredAt: new Date(),
          relatedEntryId: entry?.id,
        },
      ]),
  );
}

describe("POST /api/v1/school/pledges/:id/confirm", () => {
  it("writes what was received, confirms the pledge and tells the donor", async () => {
    const revalidate = vi.spyOn(test.app.get(RevalidationService), "revalidate");
    const pledge = await createOwnPledge({ amountTetri: 5000n });
    const transfer = transferOf({ receivedTetri: "4550" });

    const response = await confirm(pledge, transfer).expect(200);

    expect(response.body).toEqual({
      pledgeId: pledge.id,
      receivedTetri: "4550",
      bankDate: "2026-10-25",
    });
    const bankDate = firstDayCodec.decode("2026-10-25");
    const entries = await entriesOf();
    expect(entries).toMatchObject([
      {
        type: "DONATION_CONFIRMED",
        origin: "NEW",
        amountTetri: 4550n,
        pledgeId: pledge.id,
        occurredAt: bankDate,
        createdById: accountantId,
      },
    ]);
    expect(await confirmationsOf(pledge)).toMatchObject([
      {
        roundId: own.round.id,
        recipientId: own.recipientId,
        receivedTetri: 4550n,
        bankDate,
        bankTransactionRef: transfer.bankTransactionRef,
        confirmedById: accountantId,
        reversedAt: null,
      },
    ]);
    expect(await statusOf(pledge)).toBe("CONFIRMED");
    const audit = await test.prisma.auditLog.findMany({ where: { entityId: entries[0]?.id } });
    expect(audit).toMatchObject([{ actorId: accountantId, action: "donation.confirm" }]);
    expect(JSON.stringify(audit)).not.toContain(transfer.bankTransactionRef);

    await vi.waitFor(() => expect(sentTo(pledge.donorEmail)).toHaveLength(1));
    const [email] = sentTo(pledge.donorEmail);
    expect(email?.subject).toBe("დონაცია დადასტურდა");
    for (const part of [
      pledge.referenceCode,
      "45,50",
      "ეს არ არის ფორმალური ქვითარი",
      `href="http://localhost:3000/rounds/${own.round.id}"`,
    ]) {
      expect(email?.html).toContain(part);
    }
    expect(email?.html).not.toContain(transfer.bankTransactionRef);
    await vi.waitFor(() =>
      expect(revalidate).toHaveBeenCalledWith([
        `round:${own.round.id}`,
        `school:${own.school.slug}`,
      ]),
    );
  });

  it("gives a repeated request the first answer and writes nothing", async () => {
    const pledge = await createOwnPledge();
    const [key, transfer] = [randomUUID(), transferOf()];

    const first = await confirm(pledge, transfer, { key }).expect(200);
    const second = await confirm(pledge, transfer, { key }).expect(200);

    expect(second.body).toEqual(first.body);
    expect(await entriesOf()).toHaveLength(1);
    expect(await confirmationsOf(pledge)).toHaveLength(1);
    expect(await publicTotal()).toBe("5000");
    // An email of the repeat would leave before the one of this later request.
    const later = await createOwnPledge();
    await confirm(later).expect(200);
    await vi.waitFor(() => expect(sentTo(later.donorEmail)).toHaveLength(1));
    expect(sentTo(pledge.donorEmail)).toHaveLength(1);
  });

  it("does not take the key of another pledge for a repeat", async () => {
    const [first, second] = [await createOwnPledge(), await createOwnPledge()];
    const key = randomUUID();
    await confirm(first, transferOf(), { key }).expect(200);

    const response = await confirm(second, transferOf(), { key }).expect(409);

    expect(response.body).toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
    expect(await statusOf(second)).toBe("PENDING");
  });

  it("confirms one transfer once, also in another round of the same recipient", async () => {
    const transfer = transferOf();
    await confirm(await createOwnPledge(), transfer).expect(200);
    const nextRound = await createRound(test.prisma, {
      programId: own.programId,
      number: 2,
      recipientId: own.recipientId,
      status: "FUNDRAISING",
      fundraisingEndsAt: own.round.fundraisingEndsAt,
    });

    for (const roundId of [own.round.id, nextRound.id]) {
      const pledge = await createOwnPledge({ roundId });
      const response = await confirm(pledge, transfer).expect(409);
      expect(response.body).toMatchObject({ code: "BANK_TRANSACTION_ALREADY_CONFIRMED" });
      expect(await statusOf(pledge)).toBe("PENDING");
    }
    expect(await entriesOf()).toHaveLength(1);
    expect(await entriesOf(nextRound.id)).toEqual([]);
  });

  it("takes the same ID from the bank of another recipient", async () => {
    const transfer = transferOf();
    await confirm(await createOwnPledge(), transfer).expect(200);
    own = await createTenant();
    const { cookie } = await signInAs("SCHOOL_ACCOUNTANT");

    await confirm(await createOwnPledge(), transfer, { cookie }).expect(200);
  });

  it.each<PledgeStatus>(["CONFIRMED", "CANCELLED"])("refuses a %s pledge", async (status) => {
    const response = await confirm(await createOwnPledge({ status })).expect(409);

    expect(response.body).toMatchObject({ code: "PLEDGE_NOT_CONFIRMABLE" });
    expect(await entriesOf()).toEqual([]);
  });

  it("lets only one of two requests at the same time confirm a pledge", async () => {
    const pledge = await createOwnPledge();

    const answers = await Promise.all([confirm(pledge), confirm(pledge)]);

    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await entriesOf()).toHaveLength(1);
    expect(await publicTotal()).toBe("5000");
  });

  it.each<PledgeStatus>(["PENDING", "EXPIRED"])(
    "takes a transfer of the last day for a pledge that is %s",
    async (status) => {
      const pledge = await createOwnPledge({ status });

      await confirm(pledge, transferOf({ bankDate: EXPIRY_DAY })).expect(200);

      expect(await statusOf(pledge)).toBe("CONFIRMED");
    },
  );

  it.each<PledgeStatus>(["PENDING", "EXPIRED"])(
    "refuses a transfer of the next day for a pledge that is %s",
    async (status) => {
      const pledge = await createOwnPledge({ status });

      const response = await confirm(pledge, transferOf({ bankDate: DAY_AFTER_EXPIRY })).expect(
        409,
      );

      expect(response.body).toMatchObject({ code: "BANK_DATE_AFTER_PLEDGE_EXPIRY" });
      expect(await statusOf(pledge)).toBe(status);
    },
  );

  it("takes a transfer of the last day of the fundraising and refuses the next", async () => {
    const expiresAt = new Date("2026-11-25T12:00:00.000Z");
    const pledge = await createOwnPledge({ expiresAt });

    const late = await confirm(pledge, transferOf({ bankDate: "2026-11-16" })).expect(409);
    expect(late.body).toMatchObject({ code: "BANK_DATE_AFTER_FUNDRAISING_END" });
    await confirm(pledge, transferOf({ bankDate: ENDS_ON })).expect(200);
  });

  it.each(roundStatusSchema.options)("follows the status of the round: %s", async (status) => {
    const pledge = await createOwnPledge();
    await setRound({ status });

    const response = await confirm(pledge);

    if (CONFIRMABLE.includes(status)) {
      expect(response.status).toBe(200);
    } else {
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: "ROUND_NOT_ACCEPTING_CONFIRMATIONS" });
      expect(await entriesOf()).toEqual([]);
    }
  });

  it("works for a suspended school", async () => {
    await suspendSchool();

    await confirm(await createOwnPledge()).expect(200);
  });

  it("refuses a guest and the admin of the school", async () => {
    const pledge = await createOwnPledge();
    const { cookie } = await signInAs("SCHOOL_ADMIN");

    await confirm(pledge, transferOf(), { cookie: "" }).expect(401);
    const response = await confirm(pledge, transferOf(), { cookie }).expect(403);

    expect(response.body).toMatchObject({ code: "FORBIDDEN" });
    expect(await statusOf(pledge)).toBe("PENDING");
  });

  it("does not find the pledge of another school", async () => {
    const other = await createTenant();
    const pledge = await createOwnPledge({ roundId: other.round.id });

    const response = await confirm(pledge).expect(404);

    expect(response.body).toMatchObject({ code: "NOT_FOUND" });
    expect(await statusOf(pledge)).toBe("PENDING");
    expect(await entriesOf(other.round.id)).toEqual([]);
  });

  it.each([
    { receivedTetri: "0" },
    { receivedTetri: "-5000" },
    { bankDate: "2999-01-01" },
    { bankTransactionRef: " " },
  ])("refuses %j", async (change) => {
    const pledge = await createOwnPledge();

    const response = await confirm(pledge, transferOf(change)).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
    expect(await statusOf(pledge)).toBe("PENDING");
  });

  it("needs an idempotency key", async () => {
    const response = await confirm(await createOwnPledge(), transferOf(), { key: null }).expect(
      400,
    );

    expect(response.body).toMatchObject({ code: "IDEMPOTENCY_KEY_REQUIRED" });
  });
});

describe("the public total", () => {
  it("has only what was confirmed, with its corrections", async () => {
    const pledge = await createOwnPledge({ amountTetri: 9000n });
    await createOwnPledge({ amountTetri: 7000n });
    expect(await publicTotal()).toBe("0");

    await confirm(pledge, transferOf({ receivedTetri: "8000" })).expect(200);
    expect(await publicTotal()).toBe("8000");
    const page = await http().get(`/api/v1/schools/${own.school.slug}`).expect(200);
    expect(page.body).toMatchObject({ rounds: [{ confirmedTetri: "8000" }] });

    await correct(-500n);
    expect(await publicTotal()).toBe("7500");
  });
});

describe("GET /api/v1/school/rounds/:id/pledges", () => {
  interface Page {
    items: { id: string }[];
    nextCursor: string | null;
  }
  const list = (query: object = {}, { cookie = accountant, roundId = own.round.id } = {}) =>
    http().get(`/api/v1/school/rounds/${roundId}/pledges`).query(query).set({ cookie });
  const idsOf = (response: { body: unknown }) => (response.body as Page).items.map(({ id }) => id);

  it("shows the accountant the pledges that wait, with the email of the donor", async () => {
    const pledge = await createOwnPledge({ publicName: "TEST-NAME" });
    await createOwnPledge({ status: "EXPIRED" });

    const response = await list().expect(200);

    // Exactly these fields: not the public name, the token or the account of the donor.
    expect(response.body).toEqual({
      items: [
        {
          id: pledge.id,
          referenceCode: pledge.referenceCode,
          amountTetri: "5000",
          status: "PENDING",
          donorEmail: pledge.donorEmail,
          createdAt: DATES.createdAt.toISOString(),
          expiresAt: DATES.expiresAt.toISOString(),
          confirmation: null,
        },
      ],
      nextCursor: null,
    });
  });

  it("shows what was received from the ledger, with its corrections", async () => {
    const pledge = await createOwnPledge();
    const transfer = transferOf({ receivedTetri: "4000" });
    await confirm(pledge, transfer).expect(200);
    await correct(-500n);

    const response = await list({ status: "CONFIRMED" }).expect(200);

    expect(response.body).toMatchObject({
      items: [
        {
          id: pledge.id,
          amountTetri: "5000",
          status: "CONFIRMED",
          confirmation: {
            receivedTetri: "3500",
            bankDate: "2026-10-25",
            bankTransactionRef: transfer.bankTransactionRef,
          },
        },
      ],
    });
  });

  it("finds a code in every status, also a part of it in any case", async () => {
    const pending = await createOwnPledge({ referenceCode: "FSV-TSTA" });
    const expired = await createOwnPledge({ referenceCode: "FSV-TSTB", status: "EXPIRED" });

    expect(idsOf(await list({ code: "FSV-TSTB" }).expect(200))).toEqual([expired.id]);
    expect(idsOf(await list({ code: " tst" }).expect(200)).sort()).toEqual(
      [pending.id, expired.id].sort(),
    );
    expect(idsOf(await list({ code: "FSV-TST", status: "EXPIRED" }).expect(200))).toEqual([
      expired.id,
    ]);
    expect(idsOf(await list({ code: "" }).expect(200))).toEqual([pending.id]);
  });

  it("reads the list in pages, the newest first", async () => {
    const pledges: Pledge[] = [];
    for (const day of [20, 21, 22]) {
      const createdAt = new Date(`2026-10-${day}T12:00:00.000Z`);
      pledges.unshift(await createOwnPledge({ createdAt }));
    }

    const first = await list({ limit: 2 }).expect(200);
    const { nextCursor: cursor } = first.body as Page;
    const second = await list({ limit: 2, cursor }).expect(200);

    expect([...idsOf(first), ...idsOf(second)]).toEqual(pledges.map(({ id }) => id));
    expect(second.body).toMatchObject({ nextCursor: null });
  });

  it("works for a suspended school", async () => {
    const pledge = await createOwnPledge();
    await suspendSchool();

    expect(idsOf(await list().expect(200))).toEqual([pledge.id]);
  });

  it("refuses a guest and the admin of the school", async () => {
    const pledge = await createOwnPledge();
    const { cookie } = await signInAs("SCHOOL_ADMIN");

    await list({}, { cookie: "" }).expect(401);
    const response = await list({}, { cookie }).expect(403);

    expect(response.body).toMatchObject({ code: "FORBIDDEN" });
    expect(response.text).not.toContain(pledge.donorEmail);
  });

  it("does not find the round of another school", async () => {
    const other = await createTenant();
    const pledge = await createOwnPledge({ roundId: other.round.id });

    const response = await list({}, { roundId: other.round.id }).expect(404);

    expect(response.body).toMatchObject({ code: "NOT_FOUND" });
    // Not through the code either.
    expect(idsOf(await list({ code: pledge.referenceCode }).expect(200))).toEqual([]);
  });

  it.each([{ status: "PAID" }, { limit: 0 }])("refuses %j", async (query) => {
    const response = await list(query).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
  });
});

describe("the table of bank confirmations", () => {
  it("holds a transfer of a recipient once, unless it was reversed", async () => {
    const pledge = await createOwnPledge();
    const { id: otherId } = await createOwnPledge();
    const { id } = await createBankConfirmation(test.prisma, {
      pledgeId: pledge.id,
      roundId: own.round.id,
      recipientId: own.recipientId,
      confirmedById: accountantId,
    });
    const copy = () => test.prisma.$executeRaw`
      INSERT INTO "bank_confirmation" ("id", "pledgeId", "roundId", "receivedTetri", "bankDate",
        "bankTransactionRef", "recipientId", "confirmedById")
      SELECT ${randomUUID()}, ${otherId}, "roundId", "receivedTetri", "bankDate",
        "bankTransactionRef", "recipientId", "confirmedById"
      FROM "bank_confirmation" WHERE "id" = ${id}`;

    await expect(copy()).rejects.toThrow(/already exists|unique constraint/i);
    await test.prisma.bankConfirmation.update({
      where: { id },
      data: { reversedAt: new Date() },
    });
    expect(await copy()).toBe(1);
  });
});
