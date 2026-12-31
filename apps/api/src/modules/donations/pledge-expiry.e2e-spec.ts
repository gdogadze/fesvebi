import { randomUUID } from "node:crypto";
import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import type { PledgeStatus } from "@fesvebi/shared/pledge";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import pg from "pg";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest";
import { countLockWaits } from "../../../test/count-lock-waits";
import { createTestApp, TEST_JOB_SECRET, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { textOfEmail } from "../../../test/text-of-email";
import { Clock } from "../../common/clock";
import { TransactionService } from "../../common/transaction.service";
import type { Pledge, Prisma, Round, School } from "../../generated/prisma/client";
import { BATCH_SIZE } from "./pledge-expiry.service";

const HOUR_MS = 60 * 60 * 1_000;
const EXPIRES_AT = new Date("2027-02-03T12:00:00.000Z");
const beforeExpiry = (ms: number) => new Date(EXPIRES_AT.getTime() - ms);
const VERIFIED_AT = new Date("2027-01-10T12:00:00.000Z");

let test: TestApp;
let school: School;
let recipientId: string;
let round: Round;

beforeAll(async () => {
  test = await createTestApp();
});

beforeEach(async () => {
  setNow(beforeExpiry(23 * HOUR_MS));
  // A tick takes the pledges of every round.
  await test.prisma.pledge.deleteMany();
  school = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, { schoolId: school.id });
  recipientId = (
    await createRecipient(test.prisma, {
      schoolId: school.id,
      accountHolder: "TEST-HOLDER",
      treasuryCode: "222222222",
      verifiedAt: VERIFIED_AT,
    })
  ).id;
  round = await createRound(test.prisma, {
    programId,
    recipientId,
    status: "FUNDRAISING",
    fundraisingStartsAt: firstDayCodec.decode("2027-01-15"),
    fundraisingEndsAt: lastDayCodec.decode("2027-02-15"),
  });
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => test.app.close());

const setNow = (now: Date) => vi.spyOn(test.app.get(Clock), "now").mockReturnValue(now);
const setRound = (data: Prisma.RoundUncheckedUpdateInput) =>
  test.prisma.round.update({ where: { id: round.id }, data });
const setRecipient = (data: Prisma.RecipientEntityUpdateInput) =>
  test.prisma.recipientEntity.update({ where: { id: recipientId }, data });
const setSchool = (status: School["status"]) =>
  test.prisma.school.update({ where: { id: school.id }, data: { status } });

/** An address of its own for every pledge: the emails of other tests can come late. */
const addPledge = (overrides: Partial<Pledge> = {}) =>
  createPledge(test.prisma, {
    roundId: round.id,
    donorEmail: `donor-${randomUUID()}@example.com`,
    expiresAt: EXPIRES_AT,
    ...overrides,
  });
const stored = ({ id }: Pledge) => test.prisma.pledge.findUniqueOrThrow({ where: { id } });

/** Runs the scheduled job and returns what it did with pledges. */
async function tick() {
  const response = await request(test.app.getHttpServer())
    .post("/api/v1/internal/jobs/tick")
    .set("X-Job-Secret", TEST_JOB_SECRET)
    .expect(200);
  const { steps } = response.body as { steps: Record<string, number> };
  return { remindersSent: steps.remindersSent, pledgesExpired: steps.pledgesExpired };
}
const NOTHING = { remindersSent: 0, pledgesExpired: 0 };
const REMINDED = { remindersSent: 1, pledgesExpired: 0 };
const EXPIRED = { remindersSent: 0, pledgesExpired: 1 };

const sentTo = ({ donorEmail }: Pledge) => test.mail.sent.filter(({ to }) => to === donorEmail);
const receiveReminder = (pledge: Pledge) =>
  vi.waitFor(() => {
    const [email] = sentTo(pledge);
    if (!email) throw new Error("No email yet");
    return email;
  });
/** The email of a later pledge shows that the earlier ticks had their chance to send one. */
async function waitForEmails() {
  const later = await addPledge();
  await tick();
  await receiveReminder(later);
}

/** Holds the row of the pledge until `count` ticks wait for it, then changes it and commits. */
async function whileLocked(
  { id }: Pledge,
  count: number,
  data: Prisma.PledgeUpdateInput,
): Promise<Awaited<ReturnType<typeof tick>>[]> {
  let ticks: ReturnType<typeof tick>[] = [];
  await test.prisma.$transaction(async (tx) => {
    await tx.pledge.update({ where: { id }, data });
    ticks = Array.from({ length: count }, tick);
    await vi.waitUntil(async () => (await countLockWaits(test.prisma)) === count);
  });
  return Promise.all(ticks);
}

/** Runs `change` once: between the query that lists the pledges and the one with `table`. */
function changeBeforeReading(table: string, change: () => Promise<unknown>) {
  const { query } = pg.Client.prototype as unknown as {
    query: (this: unknown, ...args: unknown[]) => unknown;
  };
  let isChanged = false;
  const spy = vi.spyOn(pg.Client.prototype, "query") as unknown as Mock<typeof query>;
  spy.mockImplementation(function (this: unknown, ...args: unknown[]) {
    const [first] = args as [string | { text: string }];
    const text = typeof first === "string" ? first : first.text;
    if (isChanged || !text.startsWith("SELECT") || !text.includes(`FROM "public"."${table}"`)) {
      return query.apply(this, args);
    }
    if (text.includes('FROM "public"."pledge"')) return query.apply(this, args);
    isChanged = true;
    return change().then(() => query.apply(this, args));
  });
  return () => isChanged;
}

describe("the reminder", () => {
  it("leaves one day before the pledge expires, and once", async () => {
    const pledge = await addPledge();
    setNow(beforeExpiry(25 * HOUR_MS));
    expect(await tick()).toEqual(NOTHING);
    expect(await stored(pledge)).toEqual(pledge);

    const now = beforeExpiry(23 * HOUR_MS);
    setNow(now);
    expect(await tick()).toEqual(REMINDED);
    expect(await tick()).toEqual(NOTHING);

    expect(await stored(pledge)).toEqual({ ...pledge, expiryReminderSentAt: now });
    await waitForEmails();
    expect(sentTo(pledge)).toHaveLength(1);
  });

  it.each([
    ["from the first moment of the last day", 24 * HOUR_MS, REMINDED],
    ["not a moment earlier", 24 * HOUR_MS + 1, NOTHING],
    ["until the last moment", 1, REMINDED],
    ["not when the pledge expires, also when no tick came in time", 0, EXPIRED],
  ])("leaves %s", async (_when, ms, result) => {
    const pledge = await addPledge();
    setNow(beforeExpiry(ms));

    expect(await tick()).toEqual(result);

    if (result === REMINDED) await receiveReminder(pledge);
    else expect((await stored(pledge)).expiryReminderSentAt).toBeNull();
  });

  it("holds the code, the amount, the last day and the instructions, but no link", async () => {
    const pledge = await addPledge({ publicName: "TEST-NAME" });

    await tick();

    const { subject, html } = await receiveReminder(pledge);
    expect(subject).toBe("დონაციის ვადა მალე იწურება");
    const text = textOfEmail(html);
    for (const part of [
      `კოდი: ${pledge.referenceCode}`,
      `დანიშნულება: შემოწირულობა ${pledge.referenceCode}`,
      "თანხა: 50,00\u00a0₾",
      "მიმღები: TEST-HOLDER",
      "IBAN: GE57 XX00 0000 0000 0012 34",
      "ბანკი: სატესტო ბანკი",
      "სახაზინო კოდი: 222222222",
      "გადარიცხვის ბოლო დღე: 3 თებერვალი, 2027",
      "ბმული პირველ წერილშია",
      "თუ დონაცია შენ არ დაგიწყია, ამ წერილს ყურადღება არ მიაქციო",
    ]) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain("TEST-NAME");
    // The code stays on one line, both alone and in the purpose, and is copied as it is.
    expect(
      html.split(`<span style="white-space:nowrap">${pledge.referenceCode}</span>`),
    ).toHaveLength(3);
    expect(html).not.toContain("href=");
    expect(html).not.toContain(pledge.statusToken);
    expect((await stored(pledge)).statusToken).toBe(pledge.statusToken);
  });

  it("names the end of the fundraising when it comes before the pledge expires", async () => {
    await setRound({ fundraisingEndsAt: lastDayCodec.decode("2027-02-02") });
    const pledge = await addPledge();

    await tick();

    const { html } = await receiveReminder(pledge);
    expect(textOfEmail(html)).toContain("გადარიცხვის ბოლო დღე: 2 თებერვალი, 2027");
  });

  it("does not ask for a transfer after the fundraising, which could not be confirmed", async () => {
    await setRound({ fundraisingEndsAt: lastDayCodec.decode("2027-02-01") });
    await addPledge();

    expect(await tick()).toEqual(NOTHING);
  });

  it("leaves for a round that was closed early: the pledge still counts", async () => {
    await setRound({ status: "DISBURSING" });
    await addPledge();

    expect(await tick()).toEqual(REMINDED);
  });

  it("waits until the operator verifies the bank details, and holds the new ones", async () => {
    await setRecipient({ iban: "GE30XX0000000000005678", verifiedAt: null });
    const pledge = await addPledge();
    expect(await tick()).toEqual(NOTHING);

    await setRecipient({ verifiedAt: VERIFIED_AT });
    expect(await tick()).toEqual(REMINDED);

    const { html } = await receiveReminder(pledge);
    expect(html).toContain("GE30 XX00 0000 0000 0056 78");
  });

  it("does not send bank details that the school changes while the pledge is read", async () => {
    const pledge = await addPledge();
    const isChanged = changeBeforeReading("recipient_entity", () =>
      setRecipient({ iban: "GE30XX0000000000005678", verifiedAt: null }),
    );

    expect(await tick()).toEqual(NOTHING);

    expect(isChanged()).toBe(true);
    // Not marked, so the reminder leaves when the operator has verified the new details.
    expect(await stored(pledge)).toEqual(pledge);
    await setRecipient({ verifiedAt: VERIFIED_AT });
    expect(await tick()).toEqual(REMINDED);
    expect((await receiveReminder(pledge)).html).toContain("GE30 XX00 0000 0000 0056 78");
  });

  it("goes on after a full batch of which nothing may be sent any more", async () => {
    for (let count = 0; count <= BATCH_SIZE; count += 1) await addPledge();
    const { programId } = round;
    const other = await createRound(test.prisma, {
      ...round,
      id: undefined,
      programId,
      number: 2,
      recipientId: (
        await createRecipient(test.prisma, { schoolId: school.id, verifiedAt: VERIFIED_AT })
      ).id,
    });
    const last = await addPledge({ roundId: other.id });
    changeBeforeReading("recipient_entity", () => setRecipient({ verifiedAt: null }));

    expect(await tick()).toEqual(REMINDED);

    await receiveReminder(last);
  });

  it.each<RoundStatus>(["SUSPENDED", "CANCELLED"])(
    "asks for no money for a %s round",
    async (status) => {
      await setRound({ status });
      await addPledge();

      expect(await tick()).toEqual(NOTHING);
    },
  );

  it("asks for no money for a suspended school until it is active again", async () => {
    await addPledge();
    await setSchool("SUSPENDED");
    expect(await tick()).toEqual(NOTHING);

    await setSchool("ACTIVE");
    expect(await tick()).toEqual(REMINDED);
  });

  it("is sent once by two ticks at the same time", async () => {
    const pledge = await addPledge();

    const results = await whileLocked(pledge, 2, { publicName: null });

    expect(results.map(({ remindersSent }) => remindersSent).sort()).toEqual([0, 1]);
    await waitForEmails();
    expect(sentTo(pledge)).toHaveLength(1);
  });

  it("is not sent for a pledge that is confirmed at the same time", async () => {
    const pledge = await addPledge();

    expect(await whileLocked(pledge, 1, { status: "CONFIRMED" })).toEqual([NOTHING]);

    expect(await stored(pledge)).toEqual({ ...pledge, status: "CONFIRMED" });
  });

  it("leaves only after the commit", async () => {
    const pledge = await addPledge();
    const transactions = test.app.get(TransactionService);
    const run = transactions.run.bind(transactions);
    vi.spyOn(transactions, "run").mockImplementationOnce((work) =>
      run(async (tx, emitAfterCommit) => {
        await work(tx, emitAfterCommit);
        throw new Error("TEST: failed before the commit");
      }),
    );

    const failed = await request(test.app.getHttpServer())
      .post("/api/v1/internal/jobs/tick")
      .set("X-Job-Secret", TEST_JOB_SECRET)
      .expect(500);

    expect(failed.body).toMatchObject({ steps: NOTHING, errors: 1 });
    expect(await stored(pledge)).toEqual(pledge);
    // The next tick sends the only email.
    expect(await tick()).toEqual(REMINDED);
    await waitForEmails();
    expect(sentTo(pledge)).toHaveLength(1);
  });
});

describe("the expiry", () => {
  it("comes at its moment, once, and changes only the status", async () => {
    const pledge = await addPledge({ expiryReminderSentAt: beforeExpiry(HOUR_MS) });
    setNow(beforeExpiry(1));
    expect(await tick()).toEqual(NOTHING);
    expect(await stored(pledge)).toEqual(pledge);

    setNow(EXPIRES_AT);
    expect(await tick()).toEqual(EXPIRED);
    expect(await tick()).toEqual(NOTHING);

    expect(await stored(pledge)).toEqual({ ...pledge, status: "EXPIRED" });
  });

  it.each<RoundStatus>(["DISBURSING", "SUSPENDED", "CANCELLED"])(
    "also comes in a %s round",
    async (status) => {
      await setRound({ status });
      const pledge = await addPledge();
      setNow(EXPIRES_AT);

      expect(await tick()).toEqual(EXPIRED);

      expect((await stored(pledge)).status).toBe("EXPIRED");
    },
  );

  it("does not overwrite a confirmation at the same time", async () => {
    const pledge = await addPledge();
    setNow(EXPIRES_AT);

    expect(await whileLocked(pledge, 1, { status: "CONFIRMED" })).toEqual([NOTHING]);

    expect((await stored(pledge)).status).toBe("CONFIRMED");
  });

  it("is counted once by two ticks at the same time", async () => {
    const pledge = await addPledge();
    setNow(EXPIRES_AT);

    const results = await whileLocked(pledge, 2, { publicName: null });

    expect(results.map(({ pledgesExpired }) => pledgesExpired).sort()).toEqual([0, 1]);
    expect((await stored(pledge)).status).toBe("EXPIRED");
  });

  it("does not change the ledger and the public total", async () => {
    const total = async () => {
      const response = await request(test.app.getHttpServer()).get(`/api/v1/rounds/${round.id}`);
      return (response.body as { confirmedTetri: string }).confirmedTetri;
    };
    await addPledge();
    expect(await total()).toBe("0");
    setNow(EXPIRES_AT);

    expect(await tick()).toEqual(EXPIRED);

    expect(await total()).toBe("0");
    expect(await test.prisma.ledgerEntry.count()).toBe(0);
  });
});

it.each<PledgeStatus>(["CONFIRMED", "CANCELLED", "EXPIRED"])(
  "leaves a %s pledge as it is",
  async (status) => {
    const pledge = await addPledge({ status });

    for (const now of [beforeExpiry(HOUR_MS), EXPIRES_AT]) {
      setNow(now);
      expect(await tick()).toEqual(NOTHING);
    }

    expect(await stored(pledge)).toEqual(pledge);
  },
);

it("takes all pledges of a tick that needs more than one batch", async () => {
  for (let count = 0; count <= BATCH_SIZE; count += 1) await addPledge();

  expect(await tick()).toEqual({ ...NOTHING, remindersSent: BATCH_SIZE + 1 });
  setNow(EXPIRES_AT);
  expect(await tick()).toEqual({ ...NOTHING, pledgesExpired: BATCH_SIZE + 1 });
});
