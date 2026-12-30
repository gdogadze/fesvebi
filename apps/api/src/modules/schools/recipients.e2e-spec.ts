import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { RecipientEntity, School, User } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";

// Made up: no bank has the code XX.
const IBAN = "GE57XX0000000000001234";
const OTHER_IBAN = "GE58XX0000000000005678";
const DETAILS = {
  type: "PARTNER",
  legalName: "TEST-LEGAL-NAME",
  identificationCode: "000000001",
  accountHolder: "TEST-HOLDER",
  iban: IBAN,
  bankName: "TEST-BANK",
  treasuryCode: "000000002",
  paymentPurposeTemplate: "TEST-PURPOSE {code}",
};

let test: TestApp;
let operator: User;
let operatorCookie: string;
let school: School;
let adminCookie: string;

beforeAll(async () => {
  test = await createTestApp();
  operator = await createUser(test.prisma, { platformRole: "OPERATOR", twoFactorEnabled: true });
  operatorCookie = await cookieOf(operator, { twoFactorVerified: true });
});

beforeEach(async () => {
  school = await createSchool(test.prisma);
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
  request(test.app.getHttpServer())[method](`/api/v1/${path}`).set({ cookie }).send(body);

const list = (cookie = adminCookie) => send("get", "school/recipients", cookie);
const create = (body: object, cookie = adminCookie) =>
  send("post", "school/recipients", cookie, body);
const patch = (id: string, body: object, cookie = adminCookie) =>
  send("patch", `school/recipients/${id}`, cookie, body);
const verify = (id: string, revision = 1, cookie = operatorCookie) =>
  send("post", `operator/recipients/${id}/verify`, cookie, { revision });

const stored = (id: string) => test.prisma.recipientEntity.findUniqueOrThrow({ where: { id } });
const storedOf = ({ id: schoolId }: School) =>
  test.prisma.recipientEntity.findMany({ where: { schoolId } });
const auditOf = (id: string) =>
  test.prisma.auditLog.findMany({ where: { entityId: id }, orderBy: { createdAt: "asc" } });

const verifiedRecipient = () =>
  createRecipient(test.prisma, {
    schoolId: school.id,
    verifiedAt: new Date(),
    verifiedById: operator.id,
  });

describe("access", () => {
  it.each([
    ["a guest", () => "", 401, "UNAUTHORIZED"],
    ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
    ["the accountant", () => signInTo(school, "SCHOOL_ACCOUNTANT"), 403, "FORBIDDEN"],
    ["the operator", () => operatorCookie, 403, "FORBIDDEN"],
  ])("to the details of a school is refused to %s", async (_name, signIn, status, code) => {
    const recipient = await createRecipient(test.prisma, { schoolId: school.id });
    const cookie = await signIn();

    for (const response of [
      await list(cookie),
      await create(DETAILS, cookie),
      await patch(recipient.id, { iban: OTHER_IBAN }, cookie),
    ]) {
      expect(response.body).toMatchObject({ status, code });
    }
    expect(await storedOf(school)).toEqual([recipient]);
  });

  it.each([
    ["a guest", () => "", 401, "UNAUTHORIZED"],
    ["the admin of the school", () => adminCookie, 403, "FORBIDDEN"],
    ["the accountant", () => signInTo(school, "SCHOOL_ACCOUNTANT"), 403, "FORBIDDEN"],
    ["an operator without 2FA", () => cookieOf(operator), 403, "TWO_FACTOR_REQUIRED"],
  ])("to the verification is refused to %s", async (_name, signIn, status, code) => {
    const recipient = await createRecipient(test.prisma, { schoolId: school.id });

    const response = await verify(recipient.id, 1, await signIn());

    expect(response.body).toMatchObject({ status, code });
    expect(await stored(recipient.id)).toEqual(recipient);
    expect(await auditOf(recipient.id)).toEqual([]);
  });

  it("of school A does not reach the details of school B", async () => {
    const other = await createRecipient(test.prisma, {
      schoolId: (await createSchool(test.prisma)).id,
    });

    const listed = await list().expect(200);
    const changed = await patch(other.id, { iban: OTHER_IBAN }).expect(404);

    expect(listed.body).toEqual([]);
    expect(changed.body).toEqual((await patch("missing", { iban: OTHER_IBAN })).body);
    expect(await stored(other.id)).toEqual(other);
  });
});

describe("POST /school/recipients", () => {
  it("adds unverified details, which the admin reads in full", async () => {
    const response = await create({ ...DETAILS, iban: "ge57 xx00 0000 0000 0012 34" }).expect(201);

    const [recipient] = await storedOf(school);
    expect(recipient).toMatchObject({ ...DETAILS, schoolId: school.id, verifiedAt: null });
    expect(response.body).toEqual({
      ...DETAILS,
      id: recipient?.id,
      revision: 1,
      verifiedAt: null,
    });
    expect((await list().expect(200)).body).toEqual([response.body]);
  });

  it("takes neither a verification nor a school from the request", async () => {
    const other = await createSchool(test.prisma);
    const injected = {
      schoolId: other.id,
      verifiedAt: new Date().toISOString(),
      verifiedById: operator.id,
      revision: 9,
    };

    await create({ ...DETAILS, treasuryCode: undefined, ...injected }).expect(201);

    expect(await storedOf(other)).toEqual([]);
    expect(await storedOf(school)).toMatchObject([
      { verifiedAt: null, verifiedById: null, revision: 1, treasuryCode: null },
    ]);
  });

  it.each([
    ["type", "DONOR"],
    ["iban", "GE00XX0000000000001234"],
    ["identificationCode", "123"],
    ["paymentPurposeTemplate", "შემოწირულობა"],
  ])("refuses the %s %j", async (path, value) => {
    const response = await create({ ...DETAILS, [path]: value }).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path }] });
    expect(await storedOf(school)).toEqual([]);
  });
});

describe("PATCH /school/recipients/:id", () => {
  it.each(Object.entries({ ...DETAILS, iban: OTHER_IBAN }))(
    "takes the verification away when the %s changes",
    async (field, value) => {
      const recipient = await verifiedRecipient();

      const response = await patch(recipient.id, { [field]: value }).expect(200);

      expect(response.body).toMatchObject({ [field]: value, revision: 2, verifiedAt: null });
      expect(await stored(recipient.id)).toEqual({
        ...recipient,
        [field]: value,
        revision: 2,
        verifiedAt: null,
        verifiedById: null,
      });
    },
  );

  it("removes the treasury code", async () => {
    const { id } = await createRecipient(test.prisma, {
      schoolId: school.id,
      treasuryCode: "000000002",
    });

    await patch(id, { treasuryCode: null }).expect(200);

    expect(await stored(id)).toMatchObject({ treasuryCode: null, revision: 2 });
  });

  it("keeps the verification when the same details are saved again", async () => {
    const recipient = await verifiedRecipient();
    const { type, legalName, iban, treasuryCode } = recipient;

    await patch(recipient.id, { type, legalName, iban, treasuryCode }).expect(200);
    await patch(recipient.id, {}).expect(200);

    expect(await stored(recipient.id)).toEqual(recipient);
    expect(await auditOf(recipient.id)).toEqual([]);
  });

  it("refuses a wrong value and keeps the verification", async () => {
    const recipient = await verifiedRecipient();

    const response = await patch(recipient.id, { iban: "GE00XX0000000000001234" }).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path: "iban" }] });
    expect(await stored(recipient.id)).toEqual(recipient);
  });

  it("is refused in a suspended school, which can still read and be verified", async () => {
    const recipient = await createRecipient(test.prisma, { schoolId: school.id });
    await test.prisma.school.update({ where: { id: school.id }, data: { status: "SUSPENDED" } });

    for (const response of [await create(DETAILS), await patch(recipient.id, DETAILS)]) {
      expect(response.body).toMatchObject({ status: 403, code: "SCHOOL_SUSPENDED" });
    }

    expect((await list().expect(200)).body).toMatchObject([{ id: recipient.id }]);
    expect(await storedOf(school)).toEqual([recipient]);
    await verify(recipient.id).expect(200);
  });
});

describe("POST /operator/recipients/:id/verify", () => {
  it("stores who verified the details and when", async () => {
    const recipient = await createRecipient(test.prisma, { schoolId: school.id });

    const response = await verify(recipient.id).expect(200);

    const { verifiedAt, ...after } = await stored(recipient.id);
    expect({ ...after, verifiedAt: null }).toEqual({ ...recipient, verifiedById: operator.id });
    expect(Date.now() - Number(verifiedAt)).toBeLessThan(60_000);
    expect(response.body).toMatchObject({
      id: recipient.id,
      verifiedAt: verifiedAt?.toISOString(),
    });
  });

  it("does not verify details that changed after the operator saw them", async () => {
    const { id } = await createRecipient(test.prisma, { schoolId: school.id });
    await patch(id, { iban: OTHER_IBAN }).expect(200);

    const response = await verify(id, 1).expect(409);

    expect(response.body).toMatchObject({ code: "RECIPIENT_CHANGED" });
    expect(await stored(id)).toMatchObject({ verifiedAt: null, verifiedById: null });
    await verify(id, 2).expect(200);
  });

  it("never leaves changed details verified when both happen at once", async () => {
    for (let round = 0; round < 10; round += 1) {
      const { id } = await createRecipient(test.prisma, { schoolId: school.id });

      await Promise.all([verify(id, 1), patch(id, { iban: OTHER_IBAN }).expect(200)]);

      expect(await stored(id)).toMatchObject({ iban: OTHER_IBAN, verifiedAt: null });
    }
  });

  it("changes nothing when it is repeated", async () => {
    const { id } = await createRecipient(test.prisma, { schoolId: school.id });
    await verify(id).expect(200);
    const first = await stored(id);

    await verify(id).expect(200);

    expect(await stored(id)).toEqual(first);
    expect(await auditOf(id)).toHaveLength(1);
  });

  it("needs a revision and existing details", async () => {
    const { id } = await createRecipient(test.prisma, { schoolId: school.id });

    const withoutRevision = await send("post", `operator/recipients/${id}/verify`, operatorCookie);
    const missing = await verify("missing");

    expect(withoutRevision.body).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
    expect(missing.body).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(await stored(id)).toMatchObject({ verifiedAt: null });
  });
});

describe("the operator's schools", () => {
  const flagged = async () => {
    const response = await send("get", "operator/schools?limit=100", operatorCookie).expect(200);
    const { items } = response.body as { items: { id: string; hasUnverifiedRecipient: boolean }[] };
    return items.find(({ id }) => id === school.id)?.hasUnverifiedRecipient;
  };

  it("mark a school while it has unverified details", async () => {
    expect(await flagged()).toBe(false);
    await verifiedRecipient();
    expect(await flagged()).toBe(false);
    const { id } = await createRecipient(test.prisma, { schoolId: school.id });
    expect(await flagged()).toBe(true);

    await verify(id).expect(200);
    expect(await flagged()).toBe(false);
    await patch(id, { iban: OTHER_IBAN }).expect(200);
    expect(await flagged()).toBe(true);
  });

  it("show the full details of the opened school only", async () => {
    const created = await create(DETAILS).expect(201);
    await createRecipient(test.prisma, { schoolId: (await createSchool(test.prisma)).id });

    const response = await send("get", `operator/schools/${school.id}`, operatorCookie).expect(200);

    expect(response.body).toHaveProperty("recipients", [created.body]);
    expect(created.body).toMatchObject({ iban: IBAN });
  });
});

describe("the audit log", () => {
  it("records every action with the end of the account only, and without free text", async () => {
    const { id } = (await create(DETAILS).expect(201)).body as RecipientEntity;
    await verify(id).expect(200);
    await patch(id, { iban: OTHER_IBAN, bankName: "TEST-OTHER-BANK" }).expect(200);

    const entries = await auditOf(id);

    const first = {
      schoolId: school.id,
      type: "PARTNER",
      identificationCode: "000000001",
      accountEnding: "1234",
      treasuryCode: "000000002",
      revision: 1,
      verifiedAt: null,
    };
    const verified = { ...first, verifiedAt: expect.any(String) as string };
    const changed = { ...first, accountEnding: "5678", revision: 2 };
    expect(entries.map(({ action, before, after }) => ({ action, before, after }))).toEqual([
      { action: "recipient.create", before: null, after: first },
      { action: "recipient.verify", before: first, after: verified },
      { action: "recipient.update", before: verified, after: changed },
    ]);
    expect(entries.map(({ entityType }) => entityType)).toEqual(Array(3).fill("recipient"));
    expect(entries[1]?.actorId).toBe(operator.id);
    expect(entries[2]?.actorId).toBe(entries[0]?.actorId);
    for (const secret of [IBAN, OTHER_IBAN, "TEST-"]) {
      expect(JSON.stringify(entries)).not.toContain(secret);
    }
  });

  it("stops every change when its entry cannot be written", async () => {
    const recipient = await createRecipient(test.prisma, { schoolId: school.id });
    await test.prisma.$executeRawUnsafe(
      `ALTER TABLE "audit_log" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
    );
    try {
      await create(DETAILS).expect(500);
      await patch(recipient.id, { iban: OTHER_IBAN }).expect(500);
      await verify(recipient.id).expect(500);
    } finally {
      await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" DROP CONSTRAINT "refuse_all"`);
    }

    expect(await storedOf(school)).toEqual([recipient]);
  });
});
