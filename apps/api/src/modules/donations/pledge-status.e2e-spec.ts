import { randomInt, randomUUID } from "node:crypto";
import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import { generateReferenceCode, type PledgeStatus } from "@fesvebi/shared/pledge";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, TEST_AUTH_SECRET, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { Clock } from "../../common/clock";
import type { Pledge, Prisma, Round, School } from "../../generated/prisma/client";
import { LedgerService } from "../ledger/ledger.service";
import { hashStatusToken, statusTokenOf } from "./status-token";

const DONOR = { donorEmail: "donor@example.com", publicName: "TEST-NAME" };
/** Never given out: the alphabet of the codes has no 0. */
const UNKNOWN_CODE = "FSV-0000";
const DATES = {
  createdAt: new Date("2027-01-20T12:00:00.000Z"),
  expiresAt: new Date("2027-02-03T12:00:00.000Z"),
};

let test: TestApp;
let school: School;
let recipientId: string;
let round: Round;

beforeAll(async () => {
  test = await createTestApp();
});

beforeEach(async () => {
  setNow(new Date("2027-01-21T12:00:00.000Z"));
  school = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, {
    schoolId: school.id,
    title: "TEST-PROGRAM",
  });
  const recipient = await createRecipient(test.prisma, {
    schoolId: school.id,
    legalName: "TEST-RECIPIENT",
    accountHolder: "TEST-HOLDER",
    verifiedAt: new Date(),
  });
  recipientId = recipient.id;
  round = await createRound(test.prisma, {
    programId,
    recipientId,
    status: "FUNDRAISING",
    fundraisingEndsAt: lastDayCodec.decode("2027-02-15"),
  });
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => test.app.close());

const setNow = (now: Date) => vi.spyOn(test.app.get(Clock), "now").mockReturnValue(now);
const setRound = (data: Prisma.RoundUncheckedUpdateInput) =>
  test.prisma.round.update({ where: { id: round.id }, data });

const http = () => request(test.app.getHttpServer());

/** A pledge whose link works, like that of a real one. */
function createLinkedPledge(overrides: Partial<Pledge> = {}) {
  const idempotencyKey = randomUUID();
  return createPledge(test.prisma, {
    roundId: round.id,
    referenceCode: generateReferenceCode(randomInt),
    idempotencyKey,
    statusToken: hashStatusToken(statusTokenOf(idempotencyKey, TEST_AUTH_SECRET)),
    ...DONOR,
    ...DATES,
    ...overrides,
  });
}
/** Confirms a pledge and then corrects what was received. */
async function receive(pledgeId: string, receivedTetri: bigint, correction?: bigint) {
  const { id: actorId } = await createUser(test.prisma);
  const ledger = test.app.get(LedgerService);
  const { id: entryId } = await ledger.confirmDonation(
    {
      roundId: round.id,
      idempotencyKey: randomUUID(),
      context: { actorId, action: "donation.confirm" },
    },
    {
      pledgeId,
      receivedTetri,
      bankDate: firstDayCodec.decode("2026-10-25"),
      bankTransactionRef: randomUUID(),
    },
  );
  if (correction === undefined) return;
  await ledger.correct(
    { idempotencyKey: randomUUID(), context: { actorId, action: "ledger.correct" } },
    { entryId, amountTetri: correction, correctedTetri: receivedTetri, reason: "TEST-REASON" },
  );
}
const tokenOf = ({ idempotencyKey }: Pledge) => statusTokenOf(idempotencyKey, TEST_AUTH_SECRET);
const open = (code: string, token?: string) =>
  http()
    .get(`/api/v1/pledges/${code}`)
    .query(token === undefined ? {} : { t: token });

describe("GET /api/v1/pledges/:code", () => {
  it("shows a guest the pending pledge with the instructions, and nothing about the donor", async () => {
    const pledge = await createLinkedPledge();

    const response = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);

    expect(response.headers["cache-control"]).toBe("no-store");
    // Exactly these fields: not the email, the name, the token or an internal ID.
    expect(response.body).toEqual({
      referenceCode: pledge.referenceCode,
      status: "PENDING",
      amountTetri: "5000",
      createdAt: "2027-01-20T12:00:00.000Z",
      expiresAt: "2027-02-03T12:00:00.000Z",
      round: {
        id: round.id,
        number: round.number,
        program: { title: "TEST-PROGRAM" },
        fundraisingEndsAt: "2027-02-15",
        recipient: { legalName: "TEST-RECIPIENT", type: "SCHOOL" },
      },
      school: { name: school.name, slug: school.slug },
      transferInstructions: {
        accountHolder: "TEST-HOLDER",
        iban: "GE57XX0000000000001234",
        bankName: "სატესტო ბანკი",
        treasuryCode: null,
        purpose: `შემოწირულობა ${pledge.referenceCode}`,
      },
      transferBlock: null,
      confirmation: null,
    });
  });

  it("answers a wrong token and an unknown code in the same way", async () => {
    const pledge = await createLinkedPledge();
    const other = await createLinkedPledge();

    const answers = await Promise.all([
      open(pledge.referenceCode, "wrong"),
      open(pledge.referenceCode, ""),
      open(pledge.referenceCode, tokenOf(other)),
      // What the database holds does not open the page.
      open(pledge.referenceCode, pledge.statusToken),
      open(UNKNOWN_CODE, tokenOf(pledge)),
    ]);

    const [first] = answers;
    expect(first?.body).toMatchObject({ status: 404, code: "PLEDGE_NOT_FOUND" });
    for (const { status, body, headers } of answers) {
      expect(status).toBe(404);
      expect(body).toEqual(first?.body);
      expect(headers["cache-control"]).toBe("no-store");
    }
  });

  it("answers a missing token in the same way for every code", async () => {
    const { referenceCode } = await createLinkedPledge();

    const existing = await open(referenceCode).expect(400);
    const unknown = await open(UNKNOWN_CODE).expect(400);

    expect(existing.body).toEqual(unknown.body);
  });

  it("hides the bank details until the operator has verified them", async () => {
    const pledge = await createLinkedPledge();
    const setVerifiedAt = (verifiedAt: Date | null) =>
      test.prisma.recipientEntity.update({ where: { id: recipientId }, data: { verifiedAt } });

    const { iban } = await setVerifiedAt(null);
    const waiting = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);
    await setVerifiedAt(new Date());
    const verified = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);

    expect(waiting.body).toMatchObject({
      referenceCode: pledge.referenceCode,
      status: "PENDING",
      transferInstructions: null,
      transferBlock: "RECIPIENT_NOT_VERIFIED",
    });
    expect(waiting.text).not.toContain(iban);
    expect(waiting.text).not.toContain("TEST-HOLDER");
    expect(verified.body).toMatchObject({ transferInstructions: { iban } });
  });

  it.each<PledgeStatus>(["CONFIRMED", "EXPIRED", "CANCELLED"])(
    "gives no instructions for a pledge that is %s",
    async (status) => {
      const pledge = await createLinkedPledge({ status });

      const response = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);

      expect(response.body).toMatchObject({
        status,
        transferInstructions: null,
        transferBlock: null,
      });
    },
  );

  it.each([
    ["expires", {}],
    [
      "is in a round whose fundraising ends",
      { fundraisingEndsAt: lastDayCodec.decode("2027-02-03") },
    ],
  ])(
    "asks for the transfer until the end of the day on which the pledge %s",
    async (name, data) => {
      await setRound(data);
      const pledge = await createLinkedPledge(
        name === "expires" ? {} : { expiresAt: new Date("2027-02-10T12:00:00.000Z") },
      );
      setNow(new Date("2027-02-03T19:59:59.999Z"));
      const lastDay = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);
      setNow(new Date("2027-02-03T20:00:00.000Z"));
      const dayAfter = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);

      expect(lastDay.body).toMatchObject({
        transferInstructions: { accountHolder: "TEST-HOLDER" },
        transferBlock: null,
      });
      expect(dayAfter.body).toMatchObject({
        status: "PENDING",
        transferInstructions: null,
        transferBlock: "DEADLINE_PASSED",
      });
      expect(dayAfter.text).not.toContain("TEST-HOLDER");
    },
  );

  it.each([
    ["SUSPENDED", "ROUND_SUSPENDED"],
    ["CANCELLED", "ROUND_CANCELLED"],
  ] as const)("asks for no money for a %s round", async (status, transferBlock) => {
    await setRound({ status });
    const pledge = await createLinkedPledge();

    const response = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);

    expect(response.body).toMatchObject({
      status: "PENDING",
      transferInstructions: null,
      transferBlock,
    });
    expect(response.text).not.toContain("TEST-HOLDER");
  });

  it("asks for no money for a suspended school until it is active again", async () => {
    const pledge = await createLinkedPledge();
    const openAs = async (status: School["status"]) => {
      await test.prisma.school.update({ where: { id: school.id }, data: { status } });
      return open(pledge.referenceCode, tokenOf(pledge)).expect(200);
    };

    expect((await openAs("SUSPENDED")).body).toMatchObject({
      transferInstructions: null,
      transferBlock: "SCHOOL_SUSPENDED",
    });
    expect((await openAs("ACTIVE")).body).toMatchObject({
      transferInstructions: { accountHolder: "TEST-HOLDER" },
      transferBlock: null,
    });
  });

  it("keeps the instructions in a round that was closed early: the pledge still counts", async () => {
    await setRound({ status: "DISBURSING" });
    const pledge = await createLinkedPledge();

    const response = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);

    expect(response.body).toMatchObject({
      transferInstructions: { accountHolder: "TEST-HOLDER" },
      transferBlock: null,
    });
  });

  it("shows what the school received and when, but not the ID of the transfer", async () => {
    const pledge = await createLinkedPledge({ expiresAt: new Date("2026-11-03T12:00:00.000Z") });
    await receive(pledge.id, 4550n);

    const response = await open(pledge.referenceCode, tokenOf(pledge)).expect(200);

    expect(response.body).toMatchObject({ status: "CONFIRMED", amountTetri: "5000" });
    expect((response.body as { confirmation: unknown }).confirmation).toEqual({
      receivedTetri: "4550",
      bankDate: "2026-10-25",
    });
  });
});

describe("GET /api/v1/me/pledges", () => {
  const signInAs = async (userId: string) =>
    sessionCookie(await createSession(test.prisma, { userId }));
  const list = (cookie: string, query: object = {}) =>
    http().get("/api/v1/me/pledges").query(query).set({ cookie });
  interface Page {
    items: { referenceCode: string; statusUrl: string }[];
    nextCursor: string | null;
  }
  const pageOf = (response: { body: unknown }) => response.body as Page;
  const codesOf = (response: { body: unknown }) =>
    pageOf(response).items.map(({ referenceCode }) => referenceCode);

  it("refuses a guest", async () => {
    const response = await http().get("/api/v1/me/pledges").expect(401);
    expect(response.body).toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("shows only the donor's own pledges, without the email and the bank details", async () => {
    const donor = await createUser(test.prisma);
    const other = await createUser(test.prisma);
    const own = await createLinkedPledge({ donorUserId: donor.id });
    const foreign = await createLinkedPledge({ donorUserId: other.id });
    // Of a guest with the address of the donor: only the registration attaches it.
    await createLinkedPledge({ donorEmail: donor.email });
    const cookie = await signInAs(donor.id);

    const response = await list(cookie).expect(200);

    expect(response.headers["cache-control"]).toBe("no-store");
    const statusUrl = `http://localhost:3000/pledges/${own.referenceCode}?t=${tokenOf(own)}`;
    expect(response.body).toEqual({
      items: [
        {
          referenceCode: own.referenceCode,
          status: "PENDING",
          amountTetri: "5000",
          createdAt: "2027-01-20T12:00:00.000Z",
          expiresAt: "2027-02-03T12:00:00.000Z",
          round: { id: round.id, number: round.number, program: { title: "TEST-PROGRAM" } },
          school: { name: school.name, slug: school.slug },
          statusUrl,
          receivedTetri: null,
        },
      ],
      nextCursor: null,
    });
    const { pathname, search } = new URL(statusUrl);
    await http().get(`/api/v1${pathname}${search}`).expect(200);
    // The cursor of a foreign pledge opens nothing foreign either.
    expect(codesOf(await list(cookie, { cursor: foreign.id }).expect(200))).not.toContain(
      foreign.referenceCode,
    );
  });

  it("shows what the school received for each confirmed pledge, with the corrections", async () => {
    const { id: donorUserId } = await createUser(test.prisma);
    const received = vi.spyOn(test.app.get(LedgerService), "getReceivedByPledge");
    const pledges = [];
    for (const day of ["20", "21", "22"]) {
      const createdAt = new Date(`2027-01-${day}T12:00:00.000Z`);
      pledges.push(await createLinkedPledge({ donorUserId, createdAt }));
    }
    const [plain, corrected, reversed] = pledges.map(({ id }) => id);
    await receive(plain ?? "", 4550n);
    await receive(corrected ?? "", 7000n, -800n);
    await receive(reversed ?? "", 3000n, -3000n);

    const response = await list(await signInAs(donorUserId)).expect(200);

    // A donation that was taken back completely waits for its transfer again.
    expect(response.body).toMatchObject({
      items: [
        { status: "PENDING", amountTetri: "5000", receivedTetri: null },
        { status: "CONFIRMED", amountTetri: "5000", receivedTetri: "6200" },
        { status: "CONFIRMED", amountTetri: "5000", receivedTetri: "4550" },
      ],
    });
    expect(received).toHaveBeenCalledTimes(1);
  });

  it("goes from the newest to the oldest, page by page", async () => {
    const { id: donorUserId } = await createUser(test.prisma);
    const codes: string[] = [];
    for (const day of ["20", "22", "21"]) {
      const createdAt = new Date(`2027-01-${day}T12:00:00.000Z`);
      codes.push((await createLinkedPledge({ donorUserId, createdAt })).referenceCode);
    }
    const cookie = await signInAs(donorUserId);

    const first = await list(cookie, { limit: 2 }).expect(200);
    const cursor = pageOf(first).nextCursor;
    const second = await list(cookie, { limit: 2, cursor }).expect(200);

    expect(codesOf(first)).toEqual([codes[1], codes[2]]);
    expect(codesOf(second)).toEqual([codes[0]]);
    expect(pageOf(second).nextCursor).toBeNull();
  });

  it("refuses an invalid limit", async () => {
    const { id } = await createUser(test.prisma);
    await list(await signInAs(id), { limit: 0 }).expect(400);
  });
});
