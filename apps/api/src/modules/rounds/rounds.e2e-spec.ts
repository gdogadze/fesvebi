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
import type { Round, ScholarshipProgram, School, User } from "../../generated/prisma/client";
import { RoundStatus, type SchoolRole } from "../../generated/prisma/enums";

const EMPTY = {
  goalTetri: null,
  minScholarshipNetTetri: null,
  selectionCriteria: null,
  eligibleGroup: null,
  allocationRule: null,
  taxNote: null,
  refundPolicy: null,
  feePolicy: null,
  fundraisingStartsAt: null,
  fundraisingEndsAt: null,
  disbursementDeadline: null,
  carryoverDeadline: null,
  recipientId: null,
  disburserId: null,
  previousRoundId: null,
};
const TERMS = {
  goalTetri: "100000",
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
  carryoverDeadline: "2027-04-15",
};

let test: TestApp;
let school: School;
let program: ScholarshipProgram;
let adminCookie: string;

beforeAll(async () => {
  test = await createTestApp();
});

beforeEach(async () => {
  school = await createSchool(test.prisma);
  program = await createProgram(test.prisma, { schoolId: school.id });
  adminCookie = await signInTo(school, "SCHOOL_ADMIN");
});

afterAll(() => test.app.close());

async function cookieOf({ id: userId }: User, session: object = {}) {
  return sessionCookie(await createSession(test.prisma, { userId, ...session }));
}

/** The cookie of a new member of the school, which is active in the session. */
async function signInTo({ organizationId }: School, role: SchoolRole) {
  const user = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId: user.id, role });
  return cookieOf(user, { activeOrganizationId: organizationId });
}

const send = (method: "get" | "post" | "patch", path: string, cookie: string, body?: object) =>
  request(test.app.getHttpServer())[method](`/api/v1/school/${path}`).set({ cookie }).send(body);

const list = (cookie = adminCookie) => send("get", "rounds", cookie);
const create = (body: object, cookie = adminCookie) => send("post", "rounds", cookie, body);
const patch = (id: string, body: object, cookie = adminCookie) =>
  send("patch", `rounds/${id}`, cookie, body);

const stored = (id: string) => test.prisma.round.findUniqueOrThrow({ where: { id } });
const storedOf = ({ id: programId }: ScholarshipProgram) =>
  test.prisma.round.findMany({ where: { programId }, orderBy: { number: "asc" } });
const auditOf = (id: string) =>
  test.prisma.auditLog.findMany({
    where: { entityType: "round", entityId: id },
    orderBy: { createdAt: "asc" },
  });

/** Another school with everything that a round can refer to. */
async function createOtherSchool() {
  const other = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, { schoolId: other.id });
  return {
    round: await createRound(test.prisma, { programId }),
    recipient: await createRecipient(test.prisma, { schoolId: other.id }),
  };
}

describe("access", () => {
  it.each([
    ["a guest", () => "", 401, "UNAUTHORIZED"],
    ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
  ])("is refused to %s", async (_name, signIn, status, code) => {
    const round = await createRound(test.prisma, { programId: program.id });
    const cookie = await signIn();

    for (const response of [
      await list(cookie),
      await create(TERMS, cookie),
      await patch(round.id, TERMS, cookie),
    ]) {
      expect(response.body).toMatchObject({ status, code });
    }
    expect(await storedOf(program)).toEqual([round]);
  });

  it("lets the accountant only read", async () => {
    const round = await createRound(test.prisma, { programId: program.id });
    const cookie = await signInTo(school, "SCHOOL_ACCOUNTANT");

    expect((await list(cookie).expect(200)).body).toMatchObject([{ id: round.id }]);
    for (const response of [await create(TERMS, cookie), await patch(round.id, TERMS, cookie)]) {
      expect(response.body).toMatchObject({ status: 403, code: "FORBIDDEN" });
    }
    expect(await storedOf(program)).toEqual([round]);
  });

  it("of school A does not reach the round of school B", async () => {
    const { round: other } = await createOtherSchool();

    expect((await list().expect(200)).body).toEqual([]);
    const changed = await patch(other.id, TERMS).expect(404);

    expect(changed.body).toEqual((await patch("missing", TERMS)).body);
    expect(await stored(other.id)).toEqual(other);
  });

  it("only reads in a suspended school", async () => {
    const round = await createRound(test.prisma, { programId: program.id });
    await test.prisma.school.update({ where: { id: school.id }, data: { status: "SUSPENDED" } });

    for (const response of [await create(TERMS), await patch(round.id, TERMS)]) {
      expect(response.body).toMatchObject({ status: 403, code: "SCHOOL_SUSPENDED" });
    }
    expect((await list().expect(200)).body).toHaveLength(1);
    expect(await storedOf(program)).toEqual([round]);
  });
});

describe("POST /school/rounds", () => {
  it("creates a draft with all terms, with the money as text and whole days", async () => {
    const recipientId = (await createRecipient(test.prisma, { schoolId: school.id })).id;
    const body = { ...TERMS, recipientId, disburserId: recipientId };

    const response = await create(body).expect(201);

    const [round] = await storedOf(program);
    expect(response.body).toEqual({
      ...body,
      id: round?.id,
      number: 1,
      status: "DRAFT",
      statusBeforeSuspend: null,
      statusReason: null,
      reviewNote: null,
      previousRoundId: null,
    });
    expect(round).toMatchObject({
      goalTetri: 100000n,
      minScholarshipNetTetri: 50000n,
      fundraisingStartsAt: new Date("2027-01-14T20:00:00.000Z"),
      fundraisingEndsAt: new Date("2027-02-15T19:59:59.999Z"),
      pledgeExpiryDays: 14,
      termsLockedAt: null,
    });
    expect((await list().expect(200)).body).toEqual([response.body]);
  });

  it("creates an empty draft", async () => {
    const response = await create({}).expect(201);

    expect(response.body).toMatchObject({ ...EMPTY, number: 1, status: "DRAFT" });
  });

  it("takes neither a status nor a lock nor a program from the request", async () => {
    const { round } = await createOtherSchool();
    const injected = {
      status: "FUNDRAISING",
      number: 9,
      programId: round.programId,
      termsLockedAt: "2027-01-01T00:00:00.000Z",
      pledgeExpiryDays: 90,
      reviewNote: "TEST-NOTE",
    };

    await create({ ...TERMS, ...injected }).expect(201);

    expect(await storedOf(program)).toMatchObject([
      { status: "DRAFT", number: 1, termsLockedAt: null, pledgeExpiryDays: 14, reviewNote: null },
    ]);
  });

  it("numbers the rounds of the program, also when they are sent at once", async () => {
    await createRound(test.prisma, { programId: program.id, number: 4 });

    const responses = await Promise.all([create({}), create({}), create({})]);

    expect(responses.map(({ status }) => status)).toEqual([201, 201, 201]);
    expect((await storedOf(program)).map(({ number }) => number)).toEqual([4, 5, 6, 7]);
    const listed = (await list().expect(200)).body as Round[];
    expect(listed.map(({ number }) => number)).toEqual([7, 6, 5, 4]);
  });

  it("needs a program", async () => {
    await test.prisma.scholarshipProgram.delete({ where: { id: program.id } });

    const response = await create(TERMS).expect(409);

    expect(response.body).toMatchObject({ code: "PROGRAM_NOT_FOUND" });
  });

  it.each([
    ["goalTetri", 100000],
    ["goalTetri", "1000.50"],
    ["goalTetri", "0"],
    ["minScholarshipNetTetri", "100001"],
    ["selectionCriteria", " "],
    ["fundraisingEndsAt", "2027-01-14"],
    ["disbursementDeadline", "2027-02-15"],
    ["carryoverDeadline", "2027-03-01"],
  ])("refuses the %s %j", async (path, value) => {
    const response = await create({ ...TERMS, [path]: value }).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path }] });
    expect(await storedOf(program)).toEqual([]);
  });
});

describe("PATCH /school/rounds/:id", () => {
  it("changes only the sent terms, and empties one with null", async () => {
    const { id } = (await create(TERMS).expect(201)).body as Round;

    const response = await patch(id, { goalTetri: "200000", taxNote: null }).expect(200);

    expect(response.body).toMatchObject({ ...TERMS, goalTetri: "200000", taxNote: null });
    expect(await stored(id)).toMatchObject({ goalTetri: 200000n, taxNote: null, number: 1 });
  });

  it.each([
    [{ goalTetri: "49999" }, "minScholarshipNetTetri"],
    [{ fundraisingStartsAt: "2027-02-16" }, "fundraisingEndsAt"],
    [{ carryoverDeadline: "2027-03-15" }, "carryoverDeadline"],
  ])("refuses %j, which does not fit the stored terms", async (changes, path) => {
    const { id } = (await create(TERMS).expect(201)).body as Round;

    const response = await patch(id, changes).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path }] });
    expect(await stored(id)).toMatchObject({ goalTetri: 100000n });
    expect(await auditOf(id)).toHaveLength(1);
  });

  it("is refused after the terms were locked, whatever the status", async () => {
    for (const [index, status] of (["DRAFT", "FUNDRAISING"] as const).entries()) {
      const round = await createRound(test.prisma, {
        programId: program.id,
        number: index + 1,
        status,
        termsLockedAt: new Date(),
      });

      const response = await patch(round.id, { goalTetri: "1" }).expect(409);

      expect(response.body).toMatchObject({ code: "ROUND_TERMS_LOCKED" });
      expect(await stored(round.id)).toEqual(round);
    }
  });

  it.each(Object.values(RoundStatus).filter((status) => status !== "DRAFT"))(
    "is refused in the status %s",
    async (status) => {
      const round = await createRound(test.prisma, { programId: program.id, status });

      const response = await patch(round.id, { goalTetri: "1" }).expect(409);

      expect(response.body).toMatchObject({ code: "ROUND_NOT_EDITABLE" });
      expect(await stored(round.id)).toEqual(round);
    },
  );
});

describe("the bank details of a round", () => {
  it.each(["recipientId", "disburserId"])("in %s belong to the same school", async (field) => {
    const { recipient } = await createOtherSchool();
    const own = await createRecipient(test.prisma, { schoolId: school.id });
    const round = await createRound(test.prisma, { programId: program.id });

    for (const id of [recipient.id, "missing"]) {
      const body = { recipientId: own.id, disburserId: own.id, [field]: id };
      for (const response of [await create(body), await patch(round.id, body)]) {
        expect(response.body).toMatchObject({ status: 422, code: "RECIPIENT_NOT_FOUND" });
      }
    }
    expect(await storedOf(program)).toEqual([round]);
    // The operator has not verified them yet: a draft does not need that.
    await patch(round.id, { [field]: own.id }).expect(200);
  });
});

describe("the previous round", () => {
  it("is an earlier one of the same program", async () => {
    const first = await createRound(test.prisma, { programId: program.id });

    const created = await create({ previousRoundId: first.id }).expect(201);

    expect(created.body).toMatchObject({ number: 2, previousRoundId: first.id });
  });

  it("is refused from another program, or when it is not earlier", async () => {
    const { round: other } = await createOtherSchool();
    const round = await createRound(test.prisma, { programId: program.id });
    const later = await createRound(test.prisma, { programId: program.id, number: 2 });

    const responses = [
      await create({ previousRoundId: other.id }),
      await create({ previousRoundId: "missing" }),
      await patch(round.id, { previousRoundId: other.id }),
      await patch(round.id, { previousRoundId: round.id }),
      await patch(round.id, { previousRoundId: later.id }),
    ];

    for (const { body } of responses) {
      expect(body).toMatchObject({ status: 400, code: "PREVIOUS_ROUND_INVALID" });
    }
    expect(await storedOf(program)).toEqual([round, later]);
  });

  it("has only one next round", async () => {
    const first = await createRound(test.prisma, { programId: program.id });
    const second = await createRound(test.prisma, {
      programId: program.id,
      number: 2,
      previousRoundId: first.id,
    });
    const third = await createRound(test.prisma, { programId: program.id, number: 3 });
    const body = { previousRoundId: first.id };

    for (const response of [await create(body), await patch(third.id, body)]) {
      expect(response.body).toMatchObject({ status: 409, code: "PREVIOUS_ROUND_TAKEN" });
    }

    expect(await storedOf(program)).toEqual([first, second, third]);
    await patch(second.id, { previousRoundId: null }).expect(200);
    await patch(third.id, body).expect(200);
  });
});

describe("the audit log", () => {
  it("records who changed which terms, without free text", async () => {
    const { id } = (await create(TERMS).expect(201)).body as Round;
    await patch(id, { goalTetri: "200000", taxNote: "TEST-OTHER" }).expect(200);

    const entries = await auditOf(id);

    const first = {
      programId: program.id,
      number: 1,
      status: "DRAFT",
      goalTetri: "100000",
      minScholarshipNetTetri: "50000",
      fundraisingStartsAt: "2027-01-14T20:00:00.000Z",
      fundraisingEndsAt: "2027-02-15T19:59:59.999Z",
      disbursementDeadline: "2027-03-15T19:59:59.999Z",
      carryoverDeadline: "2027-04-15T19:59:59.999Z",
      recipientId: null,
      disburserId: null,
      previousRoundId: null,
    };
    expect(entries.map(({ action, before, after }) => ({ action, before, after }))).toEqual([
      { action: "round.create", before: null, after: first },
      { action: "round.update", before: first, after: { ...first, goalTetri: "200000" } },
    ]);
    expect(entries[0]?.actorId).toEqual(expect.any(String));
    expect(entries[1]?.actorId).toBe(entries[0]?.actorId);
    expect(JSON.stringify(entries)).not.toContain("TEST-");
  });

  it("records a change of text only, but not a save without changes", async () => {
    const { id } = (await create(TERMS).expect(201)).body as Round;

    const same = await patch(id, TERMS).expect(200);
    await patch(id, {}).expect(200);
    expect(same.body).toMatchObject(TERMS);
    expect(await auditOf(id)).toHaveLength(1);
    await patch(id, { taxNote: "TEST-OTHER" }).expect(200);

    expect(await stored(id)).toMatchObject({ taxNote: "TEST-OTHER" });
    const actions = (await auditOf(id)).map(({ action }) => action);
    expect(actions).toEqual(["round.create", "round.update"]);
  });

  it("stops every change when its entry cannot be written", async () => {
    const round = await createRound(test.prisma, { programId: program.id });
    await test.prisma.$executeRawUnsafe(
      `ALTER TABLE "audit_log" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
    );
    try {
      await create(TERMS).expect(500);
      await patch(round.id, TERMS).expect(500);
    } finally {
      await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" DROP CONSTRAINT "refuse_all"`);
    }

    expect(await storedOf(program)).toEqual([round]);
  });
});
