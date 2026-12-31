import { randomInt, randomUUID } from "node:crypto";
import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import { generateReferenceCode, type PledgeStatus } from "@fesvebi/shared/pledge";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, TEST_AUTH_SECRET, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { Pledge, Round, School } from "../../generated/prisma/client";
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

afterAll(() => test.app.close());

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

      expect(response.body).toMatchObject({ status, transferInstructions: null });
    },
  );

  it("shows what the school received and when, but not the ID of the transfer", async () => {
    const pledge = await createLinkedPledge({ expiresAt: new Date("2026-11-03T12:00:00.000Z") });
    const { id: actorId } = await createUser(test.prisma);
    await test.app.get(LedgerService).confirmDonation(
      {
        roundId: round.id,
        idempotencyKey: randomUUID(),
        context: { actorId, action: "donation.confirm" },
      },
      {
        pledgeId: pledge.id,
        receivedTetri: 4550n,
        bankDate: firstDayCodec.decode("2026-10-25"),
        bankTransactionRef: "TEST-TX-STATUS",
      },
    );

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
