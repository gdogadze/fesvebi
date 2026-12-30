import { Controller, Get, Module } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { setCookies } from "../../../test/sign-in";
import type { User } from "../../generated/prisma/client";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

@Controller("probe")
class ProbeController {
  @Get()
  visit() {
    return { visited: true };
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp({}, [ProbeModule]);
});

afterAll(() => test.app.close());

afterEach(() => {
  vi.useRealTimers();
});

const visit = (cookie: string) =>
  request(test.app.getHttpServer()).get("/api/v1/probe").set("cookie", cookie);

/** What the web calls to show who is signed in. */
const getSession = (cookie: string) =>
  request(test.app.getHttpServer()).get("/api/auth/get-session").set("cookie", cookie);

function wait(ms: number) {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + ms });
}

async function signInAs({ id: userId }: User) {
  return sessionCookie(await createSession(test.prisma, { userId }));
}

const createDonor = () => createUser(test.prisma);

const createOperator = () => createUser(test.prisma, { platformRole: "OPERATOR" });

async function createSchoolMember(role: "SCHOOL_ADMIN" | "SCHOOL_ACCOUNTANT") {
  const user = await createUser(test.prisma);
  const { organizationId } = await createSchool(test.prisma);
  await createMember(test.prisma, { organizationId, userId: user.id, role });
  return user;
}

describe.each([
  ["an operator", createOperator],
  ["a school admin", () => createSchoolMember("SCHOOL_ADMIN")],
  ["a school accountant", () => createSchoolMember("SCHOOL_ACCOUNTANT")],
])("the session of %s", (_name, createStaff) => {
  it("ends after 12 hours without a visit", async () => {
    const user = await createStaff();
    const cookie = await signInAs(user);

    wait(12 * HOUR);
    const response = await visit(cookie).expect(401);

    expect(response.body).toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(setCookies(response).join()).toMatch(/session_token=;.*Max-Age=0/);
    expect(await test.prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it("goes on for as long as the visits do", async () => {
    const cookie = await signInAs(await createStaff());

    for (let visits = 0; visits < 3; visits += 1) {
      wait(12 * HOUR - MINUTE);
      await visit(cookie).expect(200);
    }
  });

  it("cannot be renewed through Better Auth's own endpoint after 12 hours", async () => {
    const cookie = await signInAs(await createStaff());

    wait(12 * HOUR);

    expect((await getSession(cookie).expect(200)).body).toBeNull();
    await visit(cookie).expect(401);
  });
});

describe("the session of a donor", () => {
  it("ends after 30 days without a visit", async () => {
    const cookie = await signInAs(await createDonor());

    wait(30 * DAY + MINUTE);

    await visit(cookie).expect(401);
  });

  it("is extended by a visit, in the database and in the browser", async () => {
    const cookie = await signInAs(await createDonor());

    wait(29 * DAY);
    const response = await visit(cookie).expect(200);

    expect(setCookies(response).join()).toContain(`Max-Age=${(30 * DAY) / 1_000}`);
    wait(29 * DAY);
    await visit(cookie).expect(200);
  });

  it("is not written again within five minutes of the last visit", async () => {
    const cookie = await signInAs(await createDonor());

    wait(4 * MINUTE);

    expect(setCookies(await visit(cookie).expect(200))).toEqual([]);
  });
});
