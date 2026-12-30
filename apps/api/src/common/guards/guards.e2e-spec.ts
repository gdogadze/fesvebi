import { Controller, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { School } from "../../generated/prisma/client";
import type { SchoolRole, SchoolStatus } from "../../generated/prisma/enums";
import { AllowWhenSuspended } from "../decorators/allow-when-suspended.decorator";
import { CurrentUser } from "../decorators/current-user.decorator";
import { Public } from "../decorators/public.decorator";
import { RequirePlatformRole } from "../decorators/require-platform-role.decorator";
import { CurrentSchool, RequireSchoolRole } from "../decorators/require-school-role.decorator";
import { PrismaService } from "../prisma.service";
import type { SessionUser } from "./request-session";

@Controller("probe")
class ProbeController {
  @Get("default")
  byDefault(@CurrentUser() user: SessionUser) {
    return user;
  }

  @Get("public")
  @Public()
  open() {
    return { open: true };
  }

  @Get("operator")
  @RequirePlatformRole("OPERATOR")
  operator() {
    return { open: true };
  }
}

/** Members stand in for the resources of a school: its own endpoints come in later tickets. */
@Controller("probe/school")
@RequireSchoolRole("SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT")
class ProbeSchoolController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  current(@CurrentSchool() school: School) {
    return { id: school.id };
  }

  @Patch()
  update(@CurrentSchool() school: School) {
    return { id: school.id };
  }

  @Post("confirmation")
  @AllowWhenSuspended()
  @RequireSchoolRole("SCHOOL_ACCOUNTANT")
  confirm(@CurrentSchool() school: School) {
    return { id: school.id };
  }

  @Get("admin")
  @RequireSchoolRole("SCHOOL_ADMIN")
  admin() {
    return { open: true };
  }

  @Get("accountant")
  @RequireSchoolRole("SCHOOL_ACCOUNTANT")
  accountant() {
    return { open: true };
  }

  @Get("members/:id")
  async read(@CurrentSchool() school: School, @Param("id") id: string) {
    const member = await this.prisma.member.findFirst({ where: ownedBy(school, id) });
    if (!member) throw new NotFoundException();
    return { id: member.id };
  }

  @Patch("members/:id")
  async change(@CurrentSchool() school: School, @Param("id") id: string) {
    const { count } = await this.prisma.member.updateMany({
      where: ownedBy(school, id),
      data: { role: "SCHOOL_ACCOUNTANT" },
    });
    if (count === 0) throw new NotFoundException();
    return { id };
  }
}

const ownedBy = ({ id: schoolId }: School, id: string) => ({
  id,
  organization: { school: { id: schoolId } },
});

@Module({ controllers: [ProbeController, ProbeSchoolController] })
class ProbeModule {}

const UNAUTHORIZED = {
  type: "about:blank",
  title: "Unauthorized",
  status: 401,
  code: "UNAUTHORIZED",
};
const FORBIDDEN = { type: "about:blank", title: "Forbidden", status: 403, code: "FORBIDDEN" };
const TWO_FACTOR_REQUIRED = { ...FORBIDDEN, code: "TWO_FACTOR_REQUIRED" };
const NOT_FOUND = { type: "about:blank", title: "Not Found", status: 404, code: "NOT_FOUND" };

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp({}, [ProbeModule]);
});

afterAll(() => test.app.close());

const http = () => request(test.app.getHttpServer());

function get(path: string, cookie = "") {
  return http().get(`/api/v1/probe/${path}`).set("cookie", cookie);
}

async function signInAs(userId: string, activeOrganizationId: string | null = null) {
  return sessionCookie(await createSession(test.prisma, { userId, activeOrganizationId }));
}

/** A signed-in member of a new school, which is also the active one of the session. */
async function signInToSchool(role: SchoolRole) {
  const school = await createSchool(test.prisma);
  const user = await createUser(test.prisma);
  const { organizationId } = school;
  const member = await createMember(test.prisma, { organizationId, userId: user.id, role });
  return { school, user, member, cookie: await signInAs(user.id, organizationId) };
}

it("lets nobody keep an answer that is not public, a refusal included", async () => {
  const { cookie } = await signInToSchool("SCHOOL_ADMIN");
  const cacheControl = async (path: string, as?: string) =>
    (await get(path, as)).headers["cache-control"];

  for (const path of ["default", "school", "school/accountant", "school/members/unknown"]) {
    expect(await cacheControl(path, cookie)).toBe("no-store");
  }
  expect(await cacheControl("default")).toBe("no-store");
  expect(await cacheControl("public", cookie)).toBeUndefined();
});

describe("an endpoint without a decorator", () => {
  it("answers 401 without a session", async () => {
    await get("default").expect(401, UNAUTHORIZED);
  });

  it("answers 401 to a session cookie with a wrong signature", async () => {
    const { token } = await createSession(test.prisma, {
      userId: (await createUser(test.prisma)).id,
    });
    const forged = `better-auth.session_token=${token}.${"A".repeat(43)}%3D`;

    await get("default", forged).expect(401, UNAUTHORIZED);
  });

  it("gives the handler the signed-in user", async () => {
    const { id } = await createUser(test.prisma);

    await get("default", await signInAs(id)).expect(200, { id, platformRole: null });
  });
});

describe("@Public", () => {
  it("opens an endpoint to requests without a session", async () => {
    await get("public").expect(200, { open: true });
  });
});

describe("@RequirePlatformRole", () => {
  it("answers 401 without a session", async () => {
    await get("operator").expect(401, UNAUTHORIZED);
  });

  it("lets an operator through only after 2FA in this session", async () => {
    const withoutTwoFactor = await createUser(test.prisma, { platformRole: "OPERATOR" });
    const { id } = await createUser(test.prisma, {
      platformRole: "OPERATOR",
      twoFactorEnabled: true,
    });
    const verified = await createSession(test.prisma, { userId: id, twoFactorVerified: true });

    await get("operator", await sessionCookie(verified)).expect(200);
    await get("operator", await signInAs(id)).expect(403, TWO_FACTOR_REQUIRED);
    await get("operator", await signInAs(withoutTwoFactor.id)).expect(403, TWO_FACTOR_REQUIRED);
  });

  it("refuses users without the role, members of a school included", async () => {
    const donor = await createUser(test.prisma);
    const { cookie: admin } = await signInToSchool("SCHOOL_ADMIN");

    await get("operator", await signInAs(donor.id)).expect(403, FORBIDDEN);
    await get("operator", admin).expect(403, FORBIDDEN);
  });
});

describe("@RequireSchoolRole", () => {
  it("answers 401 without a session", async () => {
    await get("school").expect(401, UNAUTHORIZED);
  });

  it("lets each role only into its own endpoints", async () => {
    const { cookie: admin } = await signInToSchool("SCHOOL_ADMIN");
    const { cookie: accountant } = await signInToSchool("SCHOOL_ACCOUNTANT");

    await get("school/admin", admin).expect(200);
    await get("school/accountant", accountant).expect(200);
    await get("school/accountant", admin).expect(403, FORBIDDEN);
    await get("school/admin", accountant).expect(403, FORBIDDEN);
  });

  it("refuses a member whose session has no active organization", async () => {
    const { user } = await signInToSchool("SCHOOL_ADMIN");

    await get("school", await signInAs(user.id)).expect(403, FORBIDDEN);
  });

  it("refuses an operator who is not a member", async () => {
    const { organizationId } = await createSchool(test.prisma);
    const { id } = await createUser(test.prisma, { platformRole: "OPERATOR" });

    await get("school", await signInAs(id, organizationId)).expect(403, FORBIDDEN);
  });

  it("refuses a member from the moment the membership ends", async () => {
    const { member, cookie } = await signInToSchool("SCHOOL_ADMIN");
    await get("school", cookie).expect(200);

    await test.prisma.member.delete({ where: { id: member.id } });

    await get("school", cookie).expect(403, FORBIDDEN);
  });
});

describe("a suspended school", () => {
  const SCHOOL_SUSPENDED = { ...FORBIDDEN, code: "SCHOOL_SUSPENDED" };
  const patch = (cookie: string) => http().patch("/api/v1/probe/school").set({ cookie });
  const confirm = (cookie: string) =>
    http().post("/api/v1/probe/school/confirmation").set({ cookie });

  async function signInToSuspended(role: SchoolRole) {
    const member = await signInToSchool(role);
    await setStatus(member.school, "SUSPENDED");
    return member;
  }
  const setStatus = ({ id }: School, status: SchoolStatus) =>
    test.prisma.school.update({ where: { id }, data: { status } });

  it("can be read but not changed by its members", async () => {
    const { school, cookie } = await signInToSuspended("SCHOOL_ADMIN");

    await get("school", cookie).expect(200, { id: school.id });
    await http().head("/api/v1/probe/school").set({ cookie }).expect(200);
    await patch(cookie).expect(403, SCHOOL_SUSPENDED);
  });

  it("allows a change that is marked as allowed, to the same roles as always", async () => {
    const { school, cookie } = await signInToSuspended("SCHOOL_ACCOUNTANT");
    const { cookie: admin } = await signInToSuspended("SCHOOL_ADMIN");

    await confirm(cookie).expect(201, { id: school.id });
    await confirm(admin).expect(403, FORBIDDEN);
  });

  it("does not tell strangers that it is suspended", async () => {
    const { school } = await signInToSuspended("SCHOOL_ADMIN");
    const { id } = await createUser(test.prisma);

    await patch(await signInAs(id, school.organizationId)).expect(403, FORBIDDEN);
  });

  it("can be changed again after it is reactivated", async () => {
    const { school, cookie } = await signInToSuspended("SCHOOL_ADMIN");
    await patch(cookie).expect(403);

    await setStatus(school, "ACTIVE");

    await patch(cookie).expect(200, { id: school.id });
  });
});

describe("isolation between schools", () => {
  it("takes the school only from the session, whatever the request names", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const other = await createSchool(test.prisma);
    const named = {
      schoolId: other.id,
      organizationId: other.organizationId,
      activeOrganizationId: other.organizationId,
    };

    await get("school", cookie).query(named).expect(200, { id: school.id });
    await http()
      .patch("/api/v1/probe/school")
      .set("cookie", cookie)
      .send(named)
      .expect(200, { id: school.id });
  });

  it("refuses to activate an organization the user is not a member of", async () => {
    const { user, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { school: other } = await signInToSchool("SCHOOL_ADMIN");
    const setActive = (body: object) =>
      http()
        .post("/api/auth/organization/set-active")
        .set({ cookie, origin: "http://localhost:3000" })
        .send(body);

    const response = await setActive({ organizationId: other.organizationId }).expect(403);
    await setActive({ organizationSlug: other.slug }).expect(403);
    // The other way to change a session.
    await http()
      .post("/api/auth/update-session")
      .set({ cookie, origin: "http://localhost:3000" })
      .send({ activeOrganizationId: other.organizationId })
      .expect(400);

    expect(response.body).toMatchObject({
      code: "USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION",
    });
    const { activeOrganizationId } = await test.prisma.session.findFirstOrThrow({
      where: { userId: user.id },
    });
    expect(activeOrganizationId).not.toBe(other.organizationId);
  });

  it("changes the school when a member of two activates the other one", async () => {
    const { user, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { id, organizationId } = await createSchool(test.prisma);
    await createMember(test.prisma, { organizationId, userId: user.id, role: "SCHOOL_ACCOUNTANT" });

    await http()
      .post("/api/auth/organization/set-active")
      .set({ cookie, origin: "http://localhost:3000" })
      .send({ organizationId })
      .expect(200);

    await get("school", cookie).expect(200, { id });
    // The role in the first school does not carry over.
    await get("school/admin", cookie).expect(403, FORBIDDEN);
  });

  it("hides the resources of another school, for reading and for changing", async () => {
    const own = await signInToSchool("SCHOOL_ADMIN");
    const other = await signInToSchool("SCHOOL_ADMIN");
    const change = (memberId: string) =>
      http().patch(`/api/v1/probe/school/members/${memberId}`).set("cookie", own.cookie);

    await get(`school/members/${own.member.id}`, own.cookie).expect(200);
    await get(`school/members/${other.member.id}`, own.cookie).expect(404, NOT_FOUND);
    await get("school/members/unknown", own.cookie).expect(404, NOT_FOUND);
    await change(other.member.id).expect(404, NOT_FOUND);

    expect(
      await test.prisma.member.findUniqueOrThrow({ where: { id: other.member.id } }),
    ).toMatchObject({ role: "SCHOOL_ADMIN" });
  });
});
