import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { Clock } from "../../common/clock";
import type { RecipientEntity, Round, School } from "../../generated/prisma/client";

const STARTS_AT = firstDayCodec.decode("2027-01-15");
const ENDS_AT = lastDayCodec.decode("2027-02-15");
const INSIDE = new Date("2027-02-01T12:00:00.000Z");

let test: TestApp;
let school: School;
let programId: string;
let recipient: RecipientEntity;
let disburser: RecipientEntity;

beforeAll(async () => {
  test = await createTestApp();
});

beforeEach(async () => {
  school = await createSchool(test.prisma);
  const schoolId = school.id;
  programId = (await createProgram(test.prisma, { schoolId })).id;
  recipient = await createRecipient(test.prisma, {
    schoolId,
    identificationCode: "111111111",
    treasuryCode: "222222222",
    verifiedAt: STARTS_AT,
  });
  disburser = await createRecipient(test.prisma, { schoolId, type: "PARTNER" });
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => test.app.close());

const setNow = (now: Date) => vi.spyOn(test.app.get(Clock), "now").mockReturnValue(now);
const get = (id: string) => request(test.app.getHttpServer()).get(`/api/v1/rounds/${id}`);

const createFullRound = (overrides: Partial<Round> = {}) =>
  createRound(test.prisma, {
    programId,
    status: "FUNDRAISING",
    goalTetri: 100000n,
    minScholarshipNetTetri: 50000n,
    selectionCriteria: "TEST-CRITERIA",
    eligibleGroup: "TEST-GROUP",
    allocationRule: "TEST-ALLOCATION",
    taxNote: "TEST-TAX",
    refundPolicy: "TEST-REFUND",
    feePolicy: "TEST-FEE",
    fundraisingStartsAt: STARTS_AT,
    fundraisingEndsAt: ENDS_AT,
    disbursementDeadline: lastDayCodec.decode("2027-03-15"),
    carryoverDeadline: lastDayCodec.decode("2027-09-01"),
    recipientId: recipient.id,
    disburserId: disburser.id,
    reviewNote: "TEST-NOTE",
    ...overrides,
  });

describe("GET /api/v1/rounds/:id", () => {
  it("shows everyone the terms, the recipient and the disburser, and nothing private", async () => {
    setNow(INSIDE);
    const { id } = await createFullRound({ termsLockedAt: STARTS_AT });

    const response = await get(id).expect(200);

    // Exactly these fields: no bank details, codes, notes of the operator or internal IDs.
    expect(response.body).toEqual({
      id,
      number: 1,
      status: "FUNDRAISING",
      statusReason: null,
      goalTetri: "100000",
      confirmedTetri: "0",
      minScholarshipNetTetri: "50000",
      selectionCriteria: "TEST-CRITERIA",
      eligibleGroup: "TEST-GROUP",
      allocationRule: "TEST-ALLOCATION",
      taxNote: "TEST-TAX",
      refundPolicy: "TEST-REFUND",
      feePolicy: "TEST-FEE",
      fundraisingStartsAt: "2027-01-15",
      fundraisingEndsAt: "2027-02-15",
      disbursementDeadline: "2027-03-15",
      carryoverDeadline: "2027-09-01",
      program: { title: "სატესტო პროგრამა", description: "სატესტო აღწერა" },
      school: { name: school.name, slug: school.slug, suspended: false },
      recipient: { legalName: recipient.legalName, type: "SCHOOL" },
      disburser: { legalName: disburser.legalName, type: "PARTNER" },
      recipientVerified: true,
      pledgeAllowed: true,
      termsLocked: true,
    });
    for (const secret of [
      recipient.iban,
      recipient.identificationCode,
      "222222222",
      school.registryCode,
      school.organizationId,
      school.id,
      recipient.id,
      programId,
      "TEST-NOTE",
      "@",
    ]) {
      expect(response.text).not.toContain(secret);
    }
  });

  it.each<RoundStatus>(["DRAFT", "IN_REVIEW"])("hides a round in %s", async (status) => {
    const { id } = await createFullRound({ status });

    const response = await get(id).expect(404);

    const unknown = await get("unknown").expect(404);
    expect(response.body).toMatchObject({ status: 404, code: "ROUND_NOT_FOUND" });
    expect(response.body).toEqual(unknown.body);
  });

  it.each<[RoundStatus, pledgeAllowed: boolean]>([
    ["READY", false],
    ["FUNDRAISING", true],
    ["DISBURSING", false],
    ["CLOSED", false],
    ["SUSPENDED", false],
    ["CANCELLED", false],
  ])("shows a round in %s", async (status, pledgeAllowed) => {
    setNow(INSIDE);
    const { id } = await createFullRound({ status });

    const response = await get(id).expect(200);

    expect(response.body).toMatchObject({ id, status, pledgeAllowed, termsLocked: false });
  });

  it.each([
    ["a moment before the first day", STARTS_AT.getTime() - 1, false],
    ["from the first moment", STARTS_AT.getTime(), true],
    ["to the last moment", ENDS_AT.getTime(), true],
    ["a moment after the last day", ENDS_AT.getTime() + 1, false],
  ])("allows pledges only in the days of fundraising: %s", async (_when, now, pledgeAllowed) => {
    const { id } = await createFullRound();
    setNow(new Date(now));

    expect((await get(id).expect(200)).body).toMatchObject({ pledgeAllowed });
  });

  it("allows no pledges while the bank details of the recipient are not verified", async () => {
    setNow(INSIDE);
    const { id } = await createFullRound();
    const setVerifiedAt = (verifiedAt: Date | null) =>
      test.prisma.recipientEntity.update({ where: { id: recipient.id }, data: { verifiedAt } });

    await setVerifiedAt(null);
    expect((await get(id).expect(200)).body).toMatchObject({
      recipientVerified: false,
      pledgeAllowed: false,
    });
    await setVerifiedAt(INSIDE);
    expect((await get(id).expect(200)).body).toMatchObject({
      recipientVerified: true,
      pledgeAllowed: true,
    });
  });

  it("opens for a suspended school, without pledges", async () => {
    setNow(INSIDE);
    const { id } = await createFullRound();
    await test.prisma.school.update({ where: { id: school.id }, data: { status: "SUSPENDED" } });

    const response = await get(id).expect(200);

    expect(response.body).toMatchObject({
      status: "FUNDRAISING",
      pledgeAllowed: false,
      school: { suspended: true },
    });
  });

  it("shows why a round was cancelled, also when its terms were never filled in", async () => {
    const { id } = await createRound(test.prisma, {
      programId,
      status: "CANCELLED",
      statusReason: "TEST-REASON",
    });

    const response = await get(id).expect(200);

    expect(response.body).toMatchObject({
      status: "CANCELLED",
      statusReason: "TEST-REASON",
      goalTetri: null,
      confirmedTetri: "0",
      fundraisingStartsAt: null,
      recipient: null,
      disburser: null,
    });
  });
});
