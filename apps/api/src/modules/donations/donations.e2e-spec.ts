import { createHash, randomUUID } from "node:crypto";
import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import { generateReferenceCode, referenceCodeSchema } from "@fesvebi/shared/pledge";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { EventEmitter2 } from "@nestjs/event-emitter";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";
import { sessionCookie } from "../../../test/session-cookie";
import { textOfEmail } from "../../../test/text-of-email";
import { Clock } from "../../common/clock";
import type { Round, School } from "../../generated/prisma/client";
import { RoundsService } from "../rounds/rounds.service";

vi.mock(import("@fesvebi/shared/pledge"), async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, generateReferenceCode: vi.fn(original.generateReferenceCode) };
});

const STARTS_AT = firstDayCodec.decode("2027-01-15");
const ENDS_AT = lastDayCodec.decode("2027-02-15");
const NOW = new Date("2027-01-20T12:00:00.000Z");
const EXPIRES_AT = "2027-02-03T12:00:00.000Z";
const PLEDGE = { amountTetri: "5000", donorEmail: "donor@example.com" };

let test: TestApp;
let school: School;
let programId: string;
let recipientId: string;
let round: Round;

beforeAll(async () => {
  test = await createTestApp();
});

beforeEach(async () => {
  setNow(NOW);
  await test.prisma.pledge.deleteMany();
  school = await createSchool(test.prisma);
  programId = (await createProgram(test.prisma, { schoolId: school.id })).id;
  recipientId = (
    await createRecipient(test.prisma, {
      schoolId: school.id,
      accountHolder: "TEST-HOLDER",
      identificationCode: "111111111",
      verifiedAt: NOW,
    })
  ).id;
  round = await createOpenRound();
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => test.app.close());

const setNow = (now: Date) => vi.spyOn(test.app.get(Clock), "now").mockReturnValue(now);

const createOpenRound = (overrides: Partial<Round> = {}) =>
  createRound(test.prisma, {
    programId,
    status: "FUNDRAISING",
    fundraisingStartsAt: STARTS_AT,
    fundraisingEndsAt: ENDS_AT,
    recipientId,
    ...overrides,
  });

interface Options {
  roundId?: string;
  key?: string | null;
  token?: string | null;
  cookie?: string;
}

function pledge(
  body: object = PLEDGE,
  {
    roundId = round.id,
    key = randomUUID(),
    token = FakeTurnstileService.VALID_TOKEN,
    cookie,
  }: Options = {},
) {
  const sent = request(test.app.getHttpServer()).post(`/api/v1/rounds/${roundId}/pledges`);
  if (key) sent.set("Idempotency-Key", key);
  if (token) sent.set("X-Turnstile-Token", token);
  if (cookie) sent.set({ cookie });
  return sent.send(body);
}

interface Created {
  referenceCode: string;
  statusUrl: string;
}
const createdOf = (response: { body: unknown }) => response.body as Created;
const stored = () => test.prisma.pledge.findMany();
const lockedAt = async (id = round.id) =>
  (await test.prisma.round.findUniqueOrThrow({ where: { id } })).termsLockedAt;
const NEW_IBAN = "GE30XX0000000000005678";
/** What the school does by changing its bank details. */
const changeAccount = () =>
  test.prisma.recipientEntity.update({
    where: { id: recipientId },
    data: { iban: NEW_IBAN, verifiedAt: null },
  });
/** What the operator does after it. */
const verifyAccount = () =>
  test.prisma.recipientEntity.update({ where: { id: recipientId }, data: { verifiedAt: NOW } });
const sentTo = (address: string) => test.mail.sent.filter(({ to }) => to === address);
/** An address of its own for a test that looks at emails: those of other tests can come late. */
const newAddress = () => `donor-${randomUUID()}@example.com`;
/** An email leaves after the response. */
const receiveEmail = (address: string) =>
  vi.waitFor(() => {
    const [email] = sentTo(address);
    if (!email) throw new Error("No email yet");
    return email;
  });

describe("POST /api/v1/rounds/:id/pledges", () => {
  it("gives a guest the instructions and stores a pending pledge", async () => {
    const response = await pledge({
      ...PLEDGE,
      donorEmail: " Donor@Example.com ",
      publicName: " TEST-NAME ",
    }).expect(201);

    const { referenceCode, statusUrl } = createdOf(response);
    expect(referenceCodeSchema.safeParse(referenceCode).success).toBe(true);
    expect(response.headers["cache-control"]).toBe("no-store");
    // Exactly these fields: no other data of the recipient, the donor or the pledge.
    expect(response.body).toEqual({
      referenceCode,
      statusUrl,
      amountTetri: "5000",
      expiresAt: EXPIRES_AT,
      transferInstructions: {
        accountHolder: "TEST-HOLDER",
        iban: "GE57XX0000000000001234",
        bankName: "სატესტო ბანკი",
        treasuryCode: null,
        purpose: `შემოწირულობა ${referenceCode}`,
      },
    });
    expect(await stored()).toMatchObject([
      {
        roundId: round.id,
        referenceCode,
        amountTetri: 5000n,
        method: "BANK_TRANSFER",
        status: "PENDING",
        donorUserId: null,
        donorEmail: "donor@example.com",
        publicName: "TEST-NAME",
        expiresAt: new Date(EXPIRES_AT),
      },
    ]);
  });

  it("stores only the hash of the token in the link", async () => {
    const { referenceCode, statusUrl } = createdOf(await pledge().expect(201));

    const url = new URL(statusUrl);
    const token = url.searchParams.get("t") ?? "";
    expect(`${url.origin}${url.pathname}`).toBe(`http://localhost:3000/pledges/${referenceCode}`);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    const [saved] = await stored();
    expect(saved?.statusToken).toBe(createHash("sha256").update(token).digest("hex"));
    expect(JSON.stringify({ ...saved, amountTetri: null })).not.toContain(token);
  });

  it("connects the pledge of a signed-in donor to the account", async () => {
    const { id: userId } = await createUser(test.prisma);
    const cookie = await sessionCookie(await createSession(test.prisma, { userId }));

    await pledge(PLEDGE, { cookie }).expect(201);

    expect(await stored()).toMatchObject([{ donorUserId: userId, publicName: null }]);
  });

  it("does not touch the ledger", async () => {
    await pledge().expect(201);

    expect(await test.prisma.ledgerEntry.count()).toBe(0);
  });

  it.each([null, "invalid"])("refuses the Turnstile token %j", async (token) => {
    const response = await pledge(PLEDGE, { token }).expect(403);

    expect(response.body).toMatchObject({ code: "TURNSTILE_FAILED" });
    expect(await stored()).toEqual([]);
  });

  it.each([
    [null, "IDEMPOTENCY_KEY_REQUIRED"],
    ["not-a-uuid", "VALIDATION_FAILED"],
  ])("refuses the idempotency key %j", async (key, code) => {
    const response = await pledge(PLEDGE, { key }).expect(400);

    expect(response.body).toMatchObject({ code });
    expect(await stored()).toEqual([]);
  });

  it.each([
    { amountTetri: "0" },
    { amountTetri: "-5000" },
    { amountTetri: "50.5" },
    { amountTetri: 5000 },
    { donorEmail: "not-an-email" },
    { publicName: "a".repeat(101) },
  ])("refuses %j", async (change) => {
    const response = await pledge({ ...PLEDGE, ...change }).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
    expect(await stored()).toEqual([]);
    expect(await lockedAt()).toBeNull();
  });
});

describe("a round that takes no pledges", () => {
  async function expectRefusal(roundId: string, status: number, code: string) {
    const response = await pledge(PLEDGE, { roundId }).expect(status);
    expect(response.body).toMatchObject({ code });
    expect(await stored()).toEqual([]);
    expect(await lockedAt(roundId)).toBeNull();
  }

  it.each<RoundStatus>(["READY", "DISBURSING", "CLOSED", "SUSPENDED", "CANCELLED"])(
    "refuses in %s",
    async (status) => {
      const { id } = await createOpenRound({ number: 2, status });
      await expectRefusal(id, 409, "ROUND_NOT_ACCEPTING_PLEDGES");
    },
  );

  it.each<RoundStatus>(["DRAFT", "IN_REVIEW"])("hides a round in %s", async (status) => {
    const { id } = await createOpenRound({ number: 2, status });
    await expectRefusal(id, 404, "ROUND_NOT_FOUND");
  });

  it("does not find an unknown round", async () => {
    const response = await pledge(PLEDGE, { roundId: "unknown" }).expect(404);
    expect(response.body).toMatchObject({ code: "ROUND_NOT_FOUND" });
  });

  it.each([
    ["before the first day", STARTS_AT.getTime() - 1],
    ["after the last day", ENDS_AT.getTime() + 1],
  ])("refuses %s, also when the scheduled job is late", async (_when, now) => {
    setNow(new Date(now));
    await expectRefusal(round.id, 409, "ROUND_NOT_ACCEPTING_PLEDGES");
  });

  it.each([STARTS_AT, ENDS_AT])("accepts at %s, the edge of the period", async (now) => {
    setNow(now);
    await pledge().expect(201);
  });

  it("refuses for a suspended school", async () => {
    await test.prisma.school.update({ where: { id: school.id }, data: { status: "SUSPENDED" } });
    await expectRefusal(round.id, 403, "SCHOOL_SUSPENDED");
  });

  it("refuses while the bank details are not verified, and accepts after the operator verifies them", async () => {
    await changeAccount();
    await expectRefusal(round.id, 409, "RECIPIENT_NOT_VERIFIED");

    await verifyAccount();

    const response = await pledge().expect(201);
    expect(response.body).toMatchObject({ transferInstructions: { iban: NEW_IBAN } });
  });
});

describe("bank details that change while a pledge is created", () => {
  it("reach neither the answer nor the email", async () => {
    const rounds = test.app.get(RoundsService);
    const acceptPledge = rounds.acceptPledge.bind(rounds);
    vi.spyOn(rounds, "acceptPledge").mockImplementation(async (...args) => {
      const accepted = await acceptPledge(...args);
      await changeAccount();
      return accepted;
    });
    const donorEmail = newAddress();

    const response = await pledge({ ...PLEDGE, donorEmail }).expect(201);

    expect(response.body).toMatchObject({
      transferInstructions: { iban: "GE57XX0000000000001234" },
    });
    const { html } = await receiveEmail(donorEmail);
    expect(html).toContain("GE57 XX00 0000 0000 0012 34");
    expect(html).not.toContain("5678");
  });
});

describe("the terms of the round", () => {
  it("are frozen by the first pledge and stay so after the second", async () => {
    expect(await lockedAt()).toBeNull();

    await pledge().expect(201);
    expect(await lockedAt()).toEqual(NOW);
    setNow(new Date(NOW.getTime() + 60_000));
    await pledge().expect(201);

    expect(await lockedAt()).toEqual(NOW);
  });

  it("cannot be changed by the school after a pledge", async () => {
    const { organizationId } = school;
    const { id: userId } = await createUser(test.prisma);
    await createMember(test.prisma, { organizationId, userId, role: "SCHOOL_ADMIN" });
    const cookie = await sessionCookie(
      await createSession(test.prisma, { userId, activeOrganizationId: organizationId }),
    );
    await pledge().expect(201);

    const response = await request(test.app.getHttpServer())
      .patch(`/api/v1/school/rounds/${round.id}`)
      .set({ cookie })
      .send({ goalTetri: "1" })
      .expect(409);

    expect(response.body).toMatchObject({ code: "ROUND_TERMS_LOCKED" });
  });

  it("are frozen once by two pledges at the same time", async () => {
    // Every reading of the clock is later than the one before it.
    let ticks = 0;
    vi.spyOn(test.app.get(Clock), "now").mockImplementation(
      () => new Date(NOW.getTime() + ticks++ * 1_000),
    );
    const locks = vi.fn();
    test.app.get(EventEmitter2).on("round.termsLocked", locks);

    await Promise.all([pledge().expect(201), pledge().expect(201)]);

    expect(await stored()).toHaveLength(2);
    expect(locks).toHaveBeenCalledOnce();
    test.app.get(EventEmitter2).off("round.termsLocked", locks);
  });
});

describe("a repeated idempotency key", () => {
  it("gives the same answer, also after the fundraising, and creates and sends nothing", async () => {
    const key = randomUUID();
    const body = { ...PLEDGE, donorEmail: newAddress() };
    const first = await pledge(body, { key }).expect(201);
    await receiveEmail(body.donorEmail);
    setNow(new Date(ENDS_AT.getTime() + 1));

    const second = await pledge({ ...body, amountTetri: "9900" }, { key }).expect(201);

    expect(second.body).toEqual(first.body);
    expect(await stored()).toHaveLength(1);
    // The email of a later pledge shows that the repeat had its chance to send one.
    setNow(NOW);
    const later = newAddress();
    await pledge({ ...PLEDGE, donorEmail: later }).expect(201);
    await receiveEmail(later);
    expect(sentTo(body.donorEmail)).toHaveLength(1);
  });

  it("shows no bank details that are not verified", async () => {
    const key = randomUUID();
    const first = createdOf(await pledge(PLEDGE, { key }).expect(201));
    await changeAccount();

    const refused = await pledge(PLEDGE, { key }).expect(409);

    expect(refused.body).toMatchObject({ code: "RECIPIENT_NOT_VERIFIED" });
    expect(refused.text).not.toMatch(/GE\d\d|TEST-HOLDER|FSV-/);
    await verifyAccount();
    const repeated = await pledge(PLEDGE, { key }).expect(201);
    expect(repeated.body).toMatchObject({
      referenceCode: first.referenceCode,
      statusUrl: first.statusUrl,
      transferInstructions: { iban: NEW_IBAN },
    });
    expect(await stored()).toHaveLength(1);
  });

  it("creates one pledge when the requests come at the same time", async () => {
    const key = randomUUID();

    const answers = await Promise.all([1, 2, 3].map(() => pledge(PLEDGE, { key }).expect(201)));

    expect(await stored()).toHaveLength(1);
    for (const { body } of answers) expect(body).toEqual(answers[0]?.body);
  });

  it("is refused for another round", async () => {
    const key = randomUUID();
    await pledge(PLEDGE, { key }).expect(201);
    const other = await createOpenRound({ number: 2 });

    const response = await pledge(PLEDGE, { key, roundId: other.id }).expect(409);

    expect(response.body).toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
    expect(JSON.stringify(response.body)).not.toContain("FSV-");
    expect(await stored()).toHaveLength(1);
    expect(await lockedAt(other.id)).toBeNull();
  });
});

describe("a reference code that is taken", () => {
  it("is replaced with a new one", async () => {
    await createPledge(test.prisma, { roundId: round.id, referenceCode: "FSV-2222" });
    vi.mocked(generateReferenceCode)
      .mockReturnValueOnce("FSV-2222")
      .mockReturnValueOnce("FSV-3333");

    const response = await pledge().expect(201);

    expect(createdOf(response).referenceCode).toBe("FSV-3333");
  });

  it("fails after a few attempts and leaves nothing behind", async () => {
    await createPledge(test.prisma, { roundId: round.id, referenceCode: "FSV-2222" });
    vi.mocked(generateReferenceCode).mockClear().mockReturnValue("FSV-2222");

    const donorEmail = newAddress();
    await pledge({ ...PLEDGE, donorEmail }).expect(500);

    expect(generateReferenceCode).toHaveBeenCalledTimes(5);
    expect(await stored()).toHaveLength(1);
    expect(await lockedAt()).toBeNull();
    expect(sentTo(donorEmail)).toEqual([]);
    vi.mocked(generateReferenceCode).mockReset();
  });
});

describe("the email to the donor", () => {
  it("holds the instructions and the link", async () => {
    await test.prisma.recipientEntity.update({
      where: { id: recipientId },
      data: { treasuryCode: "222222222" },
    });
    const donorEmail = newAddress();
    const response = await pledge({ ...PLEDGE, donorEmail, publicName: "TEST-NAME" }).expect(201);
    const { referenceCode, statusUrl } = createdOf(response);

    const { subject, html } = await receiveEmail(donorEmail);

    expect(subject).toBe("გადარიცხვის ინსტრუქცია");
    expect(html).toContain(`href="${statusUrl}"`);
    // The code stays on one line and is copied as it is.
    expect(html).toContain(`<span style="white-space:nowrap">${referenceCode}</span>`);
    const text = textOfEmail(html);
    for (const part of [
      `დანიშნულება: შემოწირულობა ${referenceCode}`,
      "თანხა: 50,00\u00a0₾",
      "მიმღები: TEST-HOLDER",
      "IBAN: GE57 XX00 0000 0000 0012 34",
      "ბანკი: სატესტო ბანკი",
      "სახაზინო კოდი: 222222222",
      "გადარიცხვის ბოლო დღე: 3 თებერვალი, 2027",
      "საკომისიოს",
    ]) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain("TEST-NAME");
  });

  it("names the end of the fundraising when it comes before the pledge expires", async () => {
    setNow(new Date("2027-02-10T12:00:00.000Z"));

    const donorEmail = newAddress();
    await pledge({ ...PLEDGE, donorEmail }).expect(201);

    const { html } = await receiveEmail(donorEmail);
    expect(textOfEmail(html)).toContain("გადარიცხვის ბოლო დღე: 15 თებერვალი, 2027");
  });
});
