import { slugFromName } from "@fesvebi/shared/school-slug";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { School, ScholarshipProgram, User } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";

const PROGRAM = { slug: "test-program", title: "TEST-TITLE", description: "TEST-DESCRIPTION" };

let test: TestApp;
let school: School;
let adminCookie: string;

beforeAll(async () => {
  test = await createTestApp();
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
  request(test.app.getHttpServer())[method](`/api/v1/school/${path}`).set({ cookie }).send(body);

const list = (cookie = adminCookie) => send("get", "programs", cookie);
const create = (body: object, cookie = adminCookie) => send("post", "programs", cookie, body);
const patch = (id: string, body: object, cookie = adminCookie) =>
  send("patch", `programs/${id}`, cookie, body);

const storedOf = ({ id: schoolId }: School) =>
  test.prisma.scholarshipProgram.findMany({ where: { schoolId } });

describe("access", () => {
  it.each([
    ["a guest", () => "", 401, "UNAUTHORIZED"],
    ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
  ])("is refused to %s", async (_name, signIn, status, code) => {
    const program = await createProgram(test.prisma, { schoolId: school.id });
    const cookie = await signIn();

    for (const response of [
      await list(cookie),
      await create(PROGRAM, cookie),
      await patch(program.id, { title: "other" }, cookie),
    ]) {
      expect(response.body).toMatchObject({ status, code });
    }
    expect(await storedOf(school)).toEqual([program]);
  });

  it("lets the accountant only read", async () => {
    const program = await createProgram(test.prisma, { schoolId: school.id });
    const cookie = await signInTo(school, "SCHOOL_ACCOUNTANT");

    expect((await list(cookie).expect(200)).body).toMatchObject([{ id: program.id }]);
    for (const response of [
      await create(PROGRAM, cookie),
      await patch(program.id, { title: "other" }, cookie),
    ]) {
      expect(response.body).toMatchObject({ status: 403, code: "FORBIDDEN" });
    }
    expect(await storedOf(school)).toEqual([program]);
  });

  it("of school A does not reach the program of school B", async () => {
    const other = await createSchool(test.prisma);
    const program = await createProgram(test.prisma, { schoolId: other.id });

    expect((await list().expect(200)).body).toEqual([]);
    const changed = await patch(program.id, { title: "other" }).expect(404);
    expect(changed.body).toEqual((await patch("missing", { title: "other" })).body);
    // The slug is unique only inside a school, and the program of B does not count here.
    await create({ ...PROGRAM, schoolId: other.id }).expect(201);

    expect(await storedOf(other)).toEqual([program]);
    expect(await storedOf(school)).toMatchObject([PROGRAM]);
  });

  it("only reads in a suspended school", async () => {
    const program = await createProgram(test.prisma, { schoolId: school.id });
    await test.prisma.school.update({ where: { id: school.id }, data: { status: "SUSPENDED" } });

    for (const response of [await create(PROGRAM), await patch(program.id, PROGRAM)]) {
      expect(response.body).toMatchObject({ status: 403, code: "SCHOOL_SUSPENDED" });
    }
    await list().expect(200);
  });
});

describe("a program", () => {
  it("is created, changed and read", async () => {
    const created = await create(PROGRAM).expect(201);
    const { id } = created.body as ScholarshipProgram;
    expect(created.body).toEqual({ id, ...PROGRAM });

    const changed = await patch(id, { title: "TEST-OTHER" }).expect(200);

    expect(changed.body).toEqual({ id, ...PROGRAM, title: "TEST-OTHER" });
    expect((await list().expect(200)).body).toEqual([changed.body]);
  });

  it("is the only one of its school, also when two are sent at once", async () => {
    const responses = await Promise.all([
      create(PROGRAM),
      create({ ...PROGRAM, slug: "other-program" }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    const again = await create({ ...PROGRAM, slug: "third-program" }).expect(409);
    expect(again.body).toMatchObject({ code: "PROGRAM_ALREADY_EXISTS" });
    expect(await storedOf(school)).toHaveLength(1);
  });

  it.each([
    ["slug", "Not a slug"],
    ["title", " "],
    ["description", null],
  ])("refuses the %s %j", async (path, value) => {
    const response = await create({ ...PROGRAM, [path]: value }).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path }] });
    expect(await storedOf(school)).toEqual([]);
  });

  it("is audited without its texts", async () => {
    // The form makes the slug from the title.
    const texts = (title: string) => ({ ...PROGRAM, title, slug: slugFromName(title) });
    const { id } = (await create(texts("სატესტო სახელი")).expect(201)).body as ScholarshipProgram;
    await patch(id, texts("სხვა სახელი")).expect(200);
    await patch(id, texts("სხვა სახელი")).expect(200);

    const entries = await test.prisma.auditLog.findMany({
      where: { entityType: "program", entityId: id },
      orderBy: { createdAt: "asc" },
    });

    const recorded = { schoolId: school.id };
    expect(entries.map(({ action, before, after }) => ({ action, before, after }))).toEqual([
      { action: "program.create", before: null, after: recorded },
      { action: "program.update", before: recorded, after: recorded },
    ]);
    expect(entries.every(({ actorId }) => actorId !== null)).toBe(true);
    for (const text of ["სახელი", "sakheli", "TEST-"]) {
      expect(JSON.stringify(entries)).not.toContain(text);
    }
  });
});
