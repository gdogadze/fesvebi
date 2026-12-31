import { randomInt, randomUUID } from "node:crypto";
import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import { generateReferenceCode } from "@fesvebi/shared/pledge";
import { type RoundStatus, roundStatusSchema } from "@fesvebi/shared/rounds/status";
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
import { LedgerProbeModule, TestLedgerService } from "../../../test/ledger-harness";
import { sessionCookie } from "../../../test/session-cookie";
import { Clock } from "../../common/clock";
import { RevalidationService } from "../../common/revalidation/revalidation.service";
import type { LedgerEntry, Pledge, Round, School, User } from "../../generated/prisma/client";
import type { NewLedgerEntry } from "./ledger.repository";

const REASON = "TEST-REASON";
const BANK_DAY = "2026-10-25";
const EXPIRES_AT = new Date("2026-11-03T12:00:00.000Z");
const BEFORE_EXPIRY = new Date("2026-11-01T12:00:00.000Z");

let test: TestApp;
let ledger: TestLedgerService;
let operator: User;
let operatorCookie: string;
let school: School;
let programId: string;
let round: Round;

beforeAll(async () => {
  test = await createTestApp({}, [LedgerProbeModule]);
  ledger = test.app.get(TestLedgerService);
  operator = await createUser(test.prisma, { platformRole: "OPERATOR", twoFactorEnabled: true });
  operatorCookie = await cookieOf(operator, { twoFactorVerified: true });
});

beforeEach(async () => {
  school = await createSchool(test.prisma);
  programId = (await createProgram(test.prisma, { schoolId: school.id })).id;
  const { id: recipientId } = await createRecipient(test.prisma, { schoolId: school.id });
  round = await createRound(test.prisma, {
    programId,
    recipientId,
    status: "FUNDRAISING",
    goalTetri: 100_000n,
    fundraisingStartsAt: firstDayCodec.decode("2026-10-01"),
    fundraisingEndsAt: lastDayCodec.decode("2026-11-15"),
  });
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => test.app.close());

async function cookieOf({ id: userId }: User, session: object = {}) {
  return sessionCookie(await createSession(test.prisma, { userId, ...session }));
}

async function accountant() {
  const { organizationId } = school;
  const user = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId: user.id, role: "SCHOOL_ACCOUNTANT" });
  return cookieOf(user, { activeOrganizationId: organizationId });
}

/** Everyone who is not an operator with a second factor. */
const STRANGERS = [
  ["a guest", () => "", 401, "UNAUTHORIZED"],
  ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
  ["the accountant of the school", accountant, 403, "FORBIDDEN"],
  ["an operator without 2FA", () => cookieOf(operator), 403, "TWO_FACTOR_REQUIRED"],
] as const;

const newPledge = () =>
  createPledge(test.prisma, {
    roundId: round.id,
    referenceCode: generateReferenceCode(randomInt),
    expiresAt: EXPIRES_AT,
  });

const requestOf = () => ({
  roundId: round.id,
  idempotencyKey: randomUUID(),
  context: { actorId: operator.id, action: "ledger.probe" as const },
});

const confirm = ({ id: pledgeId }: Pledge, receivedTetri = 5000n, ref: string = randomUUID()) =>
  ledger.confirmDonation(requestOf(), {
    pledgeId,
    receivedTetri,
    bankDate: firstDayCodec.decode(BANK_DAY),
    bankTransactionRef: ref,
  });

/** An entry of a kind that no operation writes yet. */
async function write(entry: Partial<NewLedgerEntry>): Promise<LedgerEntry> {
  const [written] = await ledger.operate(requestOf(), () =>
    Promise.resolve([
      { type: "FEE", origin: "NEW", amountTetri: -100n, occurredAt: new Date(), ...entry },
    ]),
  );
  if (!written) throw new Error("Nothing was written");
  return written;
}

const http = () => request(test.app.getHttpServer());

/** `correctedTetri` is what the operator saw. Without it nobody has corrected the entry before. */
function correct(
  { id, amountTetri = 0n }: Pick<LedgerEntry, "id"> & Partial<LedgerEntry>,
  body: object,
  { key = randomUUID(), cookie = operatorCookie }: { key?: string | null; cookie?: string } = {},
) {
  const sent = http().post(`/api/v1/operator/ledger/${id}/corrections`).set({ cookie });
  if (key) sent.set("Idempotency-Key", key);
  return sent.send({ reason: REASON, correctedTetri: amountTetri.toString(), ...body });
}

const stored = () =>
  test.prisma.ledgerEntry.findMany({
    where: { roundId: round.id },
    orderBy: [{ recordedAt: "asc" }, { id: "asc" }],
  });
const statusOf = async ({ id }: Pledge) =>
  (await test.prisma.pledge.findUniqueOrThrow({ where: { id } })).status;
const confirmationsOf = ({ id: pledgeId }: Pledge) =>
  test.prisma.bankConfirmation.findMany({ where: { pledgeId } });
const setStatus = (status: RoundStatus) =>
  test.prisma.round.update({ where: { id: round.id }, data: { status } });
const setNow = (now: Date) => vi.spyOn(test.app.get(Clock), "now").mockReturnValue(now);

describe("POST /api/v1/operator/ledger/:entryId/corrections", () => {
  it("adds an entry with the reason and leaves the original as it was", async () => {
    const revalidate = vi.spyOn(test.app.get(RevalidationService), "revalidate");
    const pledge = await newPledge();
    const original = await confirm(pledge);

    const response = await correct(original, { amountTetri: "-450" }).expect(201);

    const [first, correction] = await stored();
    expect(first).toEqual(original);
    expect(correction).toMatchObject({
      type: "CORRECTION",
      origin: "NEW",
      amountTetri: -450n,
      relatedEntryId: original.id,
      pledgeId: null,
      note: REASON,
      createdById: operator.id,
    });
    expect(response.body).toEqual({
      id: correction?.id,
      relatedEntryId: original.id,
      amountTetri: "-450",
    });
    const audit = await test.prisma.auditLog.findMany({ where: { entityId: correction?.id } });
    expect(audit).toMatchObject([
      {
        actorId: operator.id,
        action: "ledger.correct",
        entityType: "ledger_entry",
        after: { type: "CORRECTION", amountTetri: "-450", relatedEntryId: original.id },
      },
    ]);
    // The reason is free text.
    expect(JSON.stringify(audit)).not.toContain(REASON);
    await vi.waitFor(() =>
      expect(revalidate).toHaveBeenCalledWith([`round:${round.id}`, `school:${school.slug}`]),
    );
  });

  it("changes the confirmed donations, the balance and the public total", async () => {
    const original = await confirm(await newPledge());

    await correct(original, { amountTetri: "-450" }).expect(201);
    // There is no upper limit: too little can be written by mistake too.
    await correct(original, { amountTetri: "2000", correctedTetri: "4550" }).expect(201);

    expect(await ledger.getConfirmedDonations(round.id)).toBe(6550n);
    expect(await ledger.getBalances(round.id)).toMatchObject({ NEW: 6550n, CARRIED: 0n });
    const page = await http().get(`/api/v1/rounds/${round.id}`).expect(200);
    expect(page.body).toMatchObject({ confirmedTetri: "6550" });
  });

  it("keeps the origin and the source round of carried money", async () => {
    const source = await createRound(test.prisma, { programId, number: 2 });
    const original = await write({
      type: "CARRYOVER_IN",
      origin: "CARRIED",
      amountTetri: 300n,
      sourceRoundId: source.id,
    });

    await correct(original, { amountTetri: "-100" }).expect(201);

    expect((await stored())[1]).toMatchObject({ origin: "CARRIED", sourceRoundId: source.id });
    expect(await ledger.getBalances(round.id)).toMatchObject({ NEW: 0n, CARRIED: 200n });
    expect(await ledger.getConfirmedDonations(round.id)).toBe(0n);
  });

  it.each(roundStatusSchema.options)("follows the status of the round: %s", async (status) => {
    const original = await confirm(await newPledge());
    await setStatus(status);

    const response = await correct(original, { amountTetri: "-1" });

    if (status === "CLOSED") {
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: "ROUND_CLOSED" });
      expect(await stored()).toEqual([original]);
    } else {
      expect(response.status).toBe(201);
    }
  });

  it("refuses to make a balance negative and changes nothing", async () => {
    const pledge = await newPledge();
    const original = await confirm(pledge);
    await write({ type: "DISBURSEMENT", amountTetri: -4000n });
    const before = await stored();

    for (const amountTetri of ["-1001", "-5000"]) {
      const response = await correct(original, { amountTetri }).expect(409);
      expect(response.body).toMatchObject({ code: "LEDGER_NEGATIVE_BALANCE" });
    }

    expect(await stored()).toEqual(before);
    expect(await statusOf(pledge)).toBe("CONFIRMED");
    expect(await confirmationsOf(pledge)).toMatchObject([{ reversedAt: null }]);
  });

  it("refuses to turn income into an expense and an expense into income", async () => {
    const donation = await confirm(await newPledge());
    const fee = await write({ type: "FEE", amountTetri: -100n });
    await correct(donation, { amountTetri: "-3000" }).expect(201);

    for (const [entry, amountTetri, correctedTetri] of [
      // Less than the original, but more than what is left of it.
      [donation, "-2001", "2000"],
      [fee, "101", "-100"],
    ] as const) {
      const response = await correct(entry, { amountTetri, correctedTetri }).expect(409);
      expect(response.body).toMatchObject({ code: "CORRECTION_CHANGES_SIGN" });
    }
    expect(await stored()).toHaveLength(3);
  });

  it("takes an expense back completely", async () => {
    await confirm(await newPledge());
    const fee = await write({ type: "FEE", amountTetri: -100n });

    await correct(fee, { amountTetri: "100" }).expect(201);

    expect(await ledger.getBalances(round.id)).toMatchObject({ NEW: 5000n });
    expect(await ledger.getConfirmedDonations(round.id)).toBe(5000n);
  });

  it("does not correct a correction or an entry that was taken back", async () => {
    const original = await confirm(await newPledge());
    const correction = await correct(original, { amountTetri: "-5000" }).expect(201);

    const { id } = correction.body as LedgerEntry;
    const ofCorrection = await correct({ id }, { amountTetri: "1" }).expect(409);
    const ofReversed = await correct(original, { amountTetri: "5000" }).expect(409);

    expect(ofCorrection.body).toMatchObject({ code: "LEDGER_ENTRY_IS_CORRECTION" });
    expect(ofReversed.body).toMatchObject({ code: "LEDGER_ENTRY_REVERSED" });
    expect(await stored()).toHaveLength(2);
  });

  it("gives a repeated request the first answer and writes nothing", async () => {
    const original = await confirm(await newPledge());
    const key = randomUUID();

    const first = await correct(original, { amountTetri: "-5000" }, { key }).expect(201);
    const second = await correct(original, { amountTetri: "-5000" }, { key }).expect(201);

    expect(second.body).toEqual(first.body);
    expect(await stored()).toHaveLength(2);
  });

  it("is not written twice when the answer was lost or another operator was faster", async () => {
    const original = await confirm(await newPledge());
    const lost = randomUUID();
    const body = { amountTetri: "-450", correctedTetri: "5000" };
    const first = await correct(original, body, { key: lost }).expect(201);

    const refused = await correct(original, body).expect(409);
    // The repeat still says what the operator saw then, and is not refused for it.
    const repeated = await correct(original, body, { key: lost }).expect(201);

    expect(refused.body).toMatchObject({ code: "LEDGER_ENTRY_CHANGED" });
    expect(repeated.body).toEqual(first.body);
    expect(await ledger.getConfirmedDonations(round.id)).toBe(4550n);
    // Whoever has seen the correction can add another one.
    await correct(original, { ...body, correctedTetri: "4550" }).expect(201);
    expect(await ledger.getConfirmedDonations(round.id)).toBe(4100n);
  });

  it("lets only one of two equal corrections at the same time through", async () => {
    const original = await confirm(await newPledge());
    const takeSome = () => correct(original, { amountTetri: "-450" });

    const answers = await Promise.all([takeSome(), takeSome()]);

    expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await ledger.getConfirmedDonations(round.id)).toBe(4550n);
  });

  it("does not take the key of another operation for a repeat", async () => {
    const [first, second] = [await confirm(await newPledge()), await confirm(await newPledge())];
    const key = randomUUID();
    await correct(first, { amountTetri: "-1" }, { key }).expect(201);

    for (const used of [key, first.idempotencyKey]) {
      const response = await correct(second, { amountTetri: "-1" }, { key: used }).expect(409);
      expect(response.body).toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
    }
    expect(await stored()).toHaveLength(3);
  });

  it("lets only one of two requests at the same time take an entry back", async () => {
    const original = await confirm(await newPledge());
    const takeBack = () => correct(original, { amountTetri: "-5000" });

    const answers = await Promise.all([takeBack(), takeBack()]);

    expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await ledger.getConfirmedDonations(round.id)).toBe(0n);
  });

  it.each(STRANGERS)("is refused to %s", async (_name, signIn, status, code) => {
    const original = await confirm(await newPledge());

    const response = await correct(original, { amountTetri: "-1" }, { cookie: await signIn() });

    expect(response.body).toMatchObject({ status, code });
    expect(await stored()).toEqual([original]);
  });

  it.each([
    { amountTetri: "0" },
    { amountTetri: "1.5" },
    { amountTetri: "-1", correctedTetri: undefined },
    { amountTetri: "-1", reason: undefined },
    { amountTetri: "-1", reason: "  " },
  ])("refuses %j", async (body) => {
    const original = await confirm(await newPledge());

    const response = await correct(original, body).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
    expect(await stored()).toEqual([original]);
  });

  it("needs an idempotency key and an entry that exists", async () => {
    const original = await confirm(await newPledge());

    const withoutKey = await correct(original, { amountTetri: "-1" }, { key: null }).expect(400);
    const missing = await correct({ id: "missing" }, { amountTetri: "-1" }).expect(404);

    expect(withoutKey.body).toMatchObject({ code: "IDEMPOTENCY_KEY_REQUIRED" });
    expect(missing.body).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("the pledge of a corrected donation", () => {
  it("stays confirmed while something is left", async () => {
    const pledge = await newPledge();

    await correct(await confirm(pledge), { amountTetri: "-4999" }).expect(201);

    expect(await statusOf(pledge)).toBe("CONFIRMED");
    expect(await confirmationsOf(pledge)).toMatchObject([{ reversedAt: null }]);
  });

  it.each([
    ["PENDING", BEFORE_EXPIRY],
    ["EXPIRED", EXPIRES_AT],
  ])("is %s again when nothing is left at %s", async (status, now) => {
    const pledge = await newPledge();
    const original = await confirm(pledge);
    await correct(original, { amountTetri: "-2000" }).expect(201);
    setNow(now);

    await correct(original, { amountTetri: "-3000", correctedTetri: "3000" }).expect(201);

    expect(await statusOf(pledge)).toBe(status);
    expect(await confirmationsOf(pledge)).toMatchObject([{ reversedAt: now }]);
    expect(test.mail.sent.filter(({ to }) => to === pledge.donorEmail)).toHaveLength(1);
  });

  it("gives its transfer to the right pledge and can be confirmed again", async () => {
    const [wrong, right] = [await newPledge(), await newPledge()];
    const ref = "TEST-TX-MOVED";
    const original = await confirm(wrong, 5000n, ref);
    await expect(confirm(right, 5000n, ref)).rejects.toMatchObject({ status: 409 });

    await correct(original, { amountTetri: "-5000" }).expect(201);
    await confirm(right, 5000n, ref);
    const again = await confirm(wrong, 700n);

    expect([await statusOf(wrong), await statusOf(right)]).toEqual(["CONFIRMED", "CONFIRMED"]);
    expect(await ledger.getConfirmedDonations(round.id)).toBe(5700n);
    expect(await ledger.getReceivedByPledge([wrong.id, right.id])).toEqual(
      new Map([
        [wrong.id, 700n],
        [right.id, 5000n],
      ]),
    );
    // Only the confirmation that counts now is taken back.
    await correct(again, { amountTetri: "-700" }).expect(201);
    expect(await confirmationsOf(right)).toMatchObject([{ reversedAt: null }]);
    expect(await statusOf(wrong)).toBe("EXPIRED");
  });
});

describe("GET /api/v1/operator/rounds/:id/ledger", () => {
  interface Page {
    items: { id: string }[];
    nextCursor: string | null;
  }
  const list = (query: object = {}, { cookie = operatorCookie, roundId = round.id } = {}) =>
    http().get(`/api/v1/operator/rounds/${roundId}/ledger`).query(query).set({ cookie });
  const idsOf = ({ items }: Page) => items.map(({ id }) => id);

  it("shows the entries, the newest first, without the donor", async () => {
    const pledge = await newPledge();
    const donation = await confirm(pledge);
    await correct(donation, { amountTetri: "-450" }).expect(201);
    const fee = await write({ type: "FEE", amountTetri: -100n });
    const [, correction] = await stored();

    const response = await list().expect(200);

    // Exactly these fields: neither the email of the donor nor the bank transaction.
    expect(response.body).toEqual({
      items: [
        {
          id: fee.id,
          type: "FEE",
          origin: "NEW",
          amountTetri: "-100",
          correctedTetri: "-100",
          occurredAt: fee.occurredAt.toISOString(),
          recordedAt: fee.recordedAt.toISOString(),
          note: null,
          relatedEntryId: null,
          referenceCode: null,
        },
        {
          id: correction?.id,
          type: "CORRECTION",
          origin: "NEW",
          amountTetri: "-450",
          correctedTetri: "-450",
          occurredAt: correction?.occurredAt.toISOString(),
          recordedAt: correction?.recordedAt.toISOString(),
          note: REASON,
          relatedEntryId: donation.id,
          referenceCode: pledge.referenceCode,
        },
        {
          id: donation.id,
          type: "DONATION_CONFIRMED",
          origin: "NEW",
          amountTetri: "5000",
          correctedTetri: "4550",
          occurredAt: firstDayCodec.decode(BANK_DAY).toISOString(),
          recordedAt: donation.recordedAt.toISOString(),
          note: null,
          relatedEntryId: null,
          referenceCode: pledge.referenceCode,
        },
      ],
      nextCursor: null,
    });
  });

  it("reads the list in pages and only of this round", async () => {
    const entries: string[] = [];
    for (const amountTetri of [1n, 2n, 3n]) {
      entries.unshift((await write({ type: "CARRYOVER_IN", origin: "CARRIED", amountTetri })).id);
    }
    const other = await createRound(test.prisma, { programId, number: 2 });

    const first = (await list({ limit: 2 }).expect(200)).body as Page;
    const second = (await list({ limit: 2, cursor: first.nextCursor }).expect(200)).body as Page;

    expect([...idsOf(first), ...idsOf(second)]).toEqual(entries);
    expect(second.nextCursor).toBeNull();
    const empty = await list({}, { roundId: other.id }).expect(200);
    expect(empty.body).toEqual({ items: [], nextCursor: null });
  });

  it.each(STRANGERS)("is refused to %s", async (_name, signIn, status, code) => {
    const response = await list({}, { cookie: await signIn() });

    expect(response.body).toMatchObject({ status, code });
  });

  it("refuses a wrong page and a round that does not exist", async () => {
    await list({ limit: 0 }).expect(400);
    await list({}, { roundId: "missing" }).expect(404);
  });
});
