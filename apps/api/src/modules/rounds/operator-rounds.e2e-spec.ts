import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { School, User } from "../../generated/prisma/client";

let test: TestApp;
let operator: User;
let operatorCookie: string;
let school: School;
let programId: string;

beforeAll(async () => {
  test = await createTestApp();
  operator = await createUser(test.prisma, { platformRole: "OPERATOR", twoFactorEnabled: true });
  operatorCookie = await cookieOf(operator, { twoFactorVerified: true });
});

beforeEach(async () => {
  await test.prisma.round.deleteMany();
  school = await createSchool(test.prisma);
  programId = (await createProgram(test.prisma, { schoolId: school.id })).id;
});

afterAll(() => test.app.close());

async function cookieOf({ id: userId }: User, session: object = {}) {
  return sessionCookie(await createSession(test.prisma, { userId, ...session }));
}

async function schoolAdmin() {
  const { organizationId } = school;
  const user = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId: user.id, role: "SCHOOL_ADMIN" });
  return cookieOf(user, { activeOrganizationId: organizationId });
}

const get = (query = "", cookie = operatorCookie) =>
  request(test.app.getHttpServer()).get(`/api/v1/operator/rounds${query}`).set({ cookie });

interface Page {
  items: { id: string }[];
  nextCursor: string | null;
}
const page = async (query?: string) => (await get(query).expect(200)).body as Page;
const ids = ({ items }: Page) => items.map(({ id }) => id);

describe("GET /operator/rounds", () => {
  it.each([
    ["a guest", () => "", 401, "UNAUTHORIZED"],
    ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
    ["the admin of a school", schoolAdmin, 403, "FORBIDDEN"],
    ["an operator without 2FA", () => cookieOf(operator), 403, "TWO_FACTOR_REQUIRED"],
  ])("is refused to %s", async (_name, signIn, status, code) => {
    const response = await get("", await signIn());

    expect(response.body).toMatchObject({ status, code });
  });

  it("shows all terms and who is verified, without the bank accounts", async () => {
    const schoolId = school.id;
    const verifiedAt = new Date("2027-01-10T10:00:00.000Z");
    const recipient = await createRecipient(test.prisma, { schoolId, verifiedAt });
    const disburser = await createRecipient(test.prisma, { schoolId, type: "PARTNER" });
    const previous = await createRound(test.prisma, { programId, status: "CLOSED" });
    const terms = {
      selectionCriteria: "TEST-CRITERIA",
      eligibleGroup: "TEST-GROUP",
      allocationRule: "TEST-ALLOCATION",
      taxNote: "TEST-TAX",
      refundPolicy: "TEST-REFUND",
      feePolicy: "TEST-FEE",
      recipientId: recipient.id,
      disburserId: disburser.id,
      previousRoundId: previous.id,
    };
    const { id } = await createRound(test.prisma, {
      ...terms,
      programId,
      number: 2,
      status: "IN_REVIEW",
      reviewNote: "TEST-NOTE",
      goalTetri: 100000n,
      minScholarshipNetTetri: 50000n,
      fundraisingStartsAt: firstDayCodec.decode("2027-01-15"),
      fundraisingEndsAt: lastDayCodec.decode("2027-02-15"),
      disbursementDeadline: lastDayCodec.decode("2027-03-15"),
      carryoverDeadline: lastDayCodec.decode("2027-09-01"),
    });

    const response = await get().expect(200);

    expect(response.body).toEqual({
      items: [
        {
          ...terms,
          id,
          number: 2,
          status: "IN_REVIEW",
          statusBeforeSuspend: null,
          statusReason: null,
          reviewNote: "TEST-NOTE",
          goalTetri: "100000",
          minScholarshipNetTetri: "50000",
          fundraisingStartsAt: "2027-01-15",
          fundraisingEndsAt: "2027-02-15",
          disbursementDeadline: "2027-03-15",
          carryoverDeadline: "2027-09-01",
          school: { name: school.name, slug: school.slug },
          program: { title: "სატესტო პროგრამა" },
          recipient: {
            legalName: recipient.legalName,
            type: "SCHOOL",
            verifiedAt: verifiedAt.toISOString(),
          },
          disburser: { legalName: disburser.legalName, type: "PARTNER", verifiedAt: null },
          previousRoundNumber: 1,
        },
      ],
      nextCursor: null,
    });
    expect(response.text).not.toContain(recipient.iban);
  });

  it("shows the rounds of every school that wait for a decision, or those of one status", async () => {
    const other = await createSchool(test.prisma);
    const otherProgram = await createProgram(test.prisma, { schoolId: other.id });
    const first = await createRound(test.prisma, { programId, status: "IN_REVIEW" });
    const second = await createRound(test.prisma, {
      programId: otherProgram.id,
      status: "IN_REVIEW",
    });
    const stopped = await createRound(test.prisma, {
      programId,
      number: 2,
      status: "SUSPENDED",
      statusBeforeSuspend: "READY",
      statusReason: "TEST-REASON",
    });

    expect(ids(await page())).toEqual([second.id, first.id]);
    expect((await page("?status=SUSPENDED")).items).toMatchObject([
      { id: stopped.id, statusReason: "TEST-REASON", recipient: null, goalTetri: null },
    ]);
    expect(ids(await page("?status=DRAFT"))).toEqual([]);
  });

  it("goes page by page, also when the last round of a page has left the list", async () => {
    const created: string[] = [];
    for (const number of [1, 2, 3]) {
      created.unshift(
        (await createRound(test.prisma, { programId, number, status: "IN_REVIEW" })).id,
      );
    }

    const first = await page("?limit=1");
    await test.prisma.round.update({ where: { id: created[0] }, data: { status: "READY" } });
    const rest = await page(`?limit=2&cursor=${first.nextCursor}`);

    expect(ids(first)).toEqual(created.slice(0, 1));
    expect(ids(rest)).toEqual(created.slice(1));
    expect(rest.nextCursor).toBeNull();
  });

  it.each(["?status=OTHER", "?limit=0", "?limit=101"])("refuses %s", async (query) => {
    const response = await get(query).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
  });
});
