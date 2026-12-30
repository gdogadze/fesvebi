import { Controller, Get, Module } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createInvitation } from "../../../test/factories/invitation.factory";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { cookieHeader, signIn } from "../../../test/sign-in";
import { RequireSchoolRole } from "../../common/decorators/require-school-role.decorator";
import { TransactionService } from "../../common/transaction.service";
import type { User } from "../../generated/prisma/client";
import { AuthService } from "./auth.service";
import { InvitationsService } from "./invitations.service";

const INVITED = "invited@example.com";

@Controller("probe")
class ProbeController {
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
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp({}, [ProbeModule]);
});

beforeEach(() => {
  test.mail.sent.length = 0;
});

afterAll(() => test.app.close());

const http = () => request(test.app.getHttpServer());

const get = (path: string, cookie = "") => http().get(`/api/v1/${path}`).set("cookie", cookie);

const view = (token: string, cookie = "") => get("invitation", cookie).query({ token });

const accept = (invitationId: string, cookie = "") =>
  http()
    .post("/api/auth/organization/accept-invitation")
    .set({ cookie, origin: "http://localhost:3000" })
    .send({ invitationId });

/** A new user with a session, and the cookie of it. */
async function signInAs(overrides: Partial<User> = {}) {
  const user = await createUser(test.prisma, overrides);
  return {
    ...user,
    cookie: await sessionCookie(await createSession(test.prisma, { userId: user.id })),
  };
}

const HOUR_AGO = () => new Date(Date.now() - 60 * 60 * 1_000);

it("creates an invitation that Better Auth accepts from the invited address", async () => {
  const { organizationId } = await createSchool(test.prisma);
  const { id: inviterId } = await createUser(test.prisma, { platformRole: "OPERATOR" });
  await test.app.get(TransactionService).run((tx, emitAfterCommit) =>
    test.app.get(InvitationsService).create(tx, emitAfterCommit, {
      organizationId,
      email: INVITED,
      role: "SCHOOL_ADMIN",
      inviterId,
    }),
  );
  const { id: invitationId } = await test.prisma.invitation.findFirstOrThrow();
  const { id: userId, cookie } = await signInAs({ email: INVITED });

  await accept(invitationId, cookie).expect(200);

  const members = await test.prisma.member.findMany({ where: { organizationId } });
  expect(members).toMatchObject([{ userId, role: "SCHOOL_ADMIN" }]);
});

it("sends the same email when Better Auth itself creates an invitation", async () => {
  const { organizationId } = await createSchool(test.prisma);
  const organization = await test.prisma.organization.findUniqueOrThrow({
    where: { id: organizationId },
  });
  const { plugins } = test.app.get(AuthService).auth.options;
  const { options } = plugins.find(({ id }) => id === "organization") as unknown as {
    options: { sendInvitationEmail: (invitation: object) => Promise<void> };
  };

  await options.sendInvitationEmail({ id: "test-token", email: INVITED, organization });

  await vi.waitFor(() => expect(test.mail.sent).toHaveLength(1));
  const [message] = test.mail.sent;
  expect(message).toMatchObject({ to: INVITED, subject: "მოწვევა სკოლის პანელში" });
  expect(message?.html).toContain('href="http://localhost:3000/invite/test-token"');
  expect(message?.html).toContain(organization.name);
});

describe("GET /invitation", () => {
  it("answers 401 without a session", async () => {
    const { id } = await createInvitation(test.prisma, { email: "guest@example.com" });

    const { body } = (await view(id).expect(401)) as { body: object };

    expect(body).toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("shows the school and the role, and nothing else, to the invited user", async () => {
    const { email, cookie } = await signInAs();
    const school = await createSchool(test.prisma);
    const { id } = await createInvitation(test.prisma, {
      email,
      organizationId: school.organizationId,
      role: "SCHOOL_ACCOUNTANT",
    });

    await view(id, cookie).expect(200, { schoolName: school.name, role: "SCHOOL_ACCOUNTANT" });
  });

  it("needs a token", async () => {
    const { cookie } = await signInAs();

    const { body } = (await get("invitation", cookie).expect(400)) as { body: object };

    expect(body).toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it.each([
    ["an unknown token", 404, "INVITATION_NOT_FOUND", null],
    ["a cancelled invitation", 404, "INVITATION_NOT_FOUND", { status: "canceled" }],
    ["an accepted invitation", 409, "INVITATION_ALREADY_ACCEPTED", { status: "accepted" }],
    ["an expired invitation", 410, "INVITATION_EXPIRED", { expiresAt: HOUR_AGO() }],
  ])("explains %s", async (_name, status, code, overrides) => {
    const { email, cookie } = await signInAs();
    const token = overrides
      ? (await createInvitation(test.prisma, { email, ...overrides })).id
      : "unknown";

    const { body } = (await view(token, cookie).expect(status)) as { body: object };

    expect(body).toMatchObject({ status, code });
  });

  it.each([
    ["pending", {}],
    ["accepted", { status: "accepted" }],
    ["expired", { expiresAt: HOUR_AGO() }],
  ])("tells another user only that a %s invitation is not theirs", async (_name, overrides) => {
    const { cookie } = await signInAs();
    const { id } = await createInvitation(test.prisma, {
      email: "someone-else@example.com",
      ...overrides,
    });

    await view(id, cookie).expect(403, {
      type: "about:blank",
      title: "Forbidden",
      status: 403,
      code: "INVITATION_EMAIL_MISMATCH",
    });
  });
});

describe("accepting an invitation", () => {
  it.each([
    ["SCHOOL_ADMIN", "admin", "accountant"],
    ["SCHOOL_ACCOUNTANT", "accountant", "admin"],
  ] as const)("makes the user a %s and opens the school", async (role, own, other) => {
    const { id: userId, email, cookie } = await signInAs();
    const { id, organizationId } = await createInvitation(test.prisma, { email, role });
    await get(`probe/${own}`, cookie).expect(403);

    await accept(id, cookie).expect(200);

    expect(await test.prisma.member.findMany({ where: { userId } })).toMatchObject([
      { organizationId, role },
    ]);
    expect(await test.prisma.session.findFirstOrThrow({ where: { userId } })).toMatchObject({
      activeOrganizationId: organizationId,
    });
    await get(`probe/${own}`, cookie).expect(200);
    await get(`probe/${other}`, cookie).expect(403);
  });

  it("works after signing in with a link sent to the invited address", async () => {
    const email = "New.Admin@example.com";
    const { id } = await createInvitation(test.prisma, { email: email.toLowerCase() });
    const cookie = cookieHeader(await signIn(test, email));

    await view(id, cookie).expect(200);
    await accept(id, cookie).expect(200);

    await get("probe/admin", cookie).expect(200);
  });

  it("activates the new school for a member of another one", async () => {
    const { id: userId, email, cookie } = await signInAs();
    const { organizationId } = await createSchool(test.prisma);
    await createMember(test.prisma, { organizationId, userId, role: "SCHOOL_ADMIN" });
    const invitation = await createInvitation(test.prisma, { email });

    await accept(invitation.id, cookie).expect(200);

    expect(await test.prisma.member.count({ where: { userId } })).toBe(2);
    expect(await test.prisma.session.findFirstOrThrow({ where: { userId } })).toMatchObject({
      activeOrganizationId: invitation.organizationId,
    });
  });

  it("is refused without a session", async () => {
    const { id } = await createInvitation(test.prisma, { email: "nobody@example.com" });

    await accept(id).expect(401);
  });

  it.each([
    ["another address", {}, { email: "another@example.com" }, 403],
    ["the invited address if it is not verified", { emailVerified: false }, {}, 403],
    ["the invited address after 48 hours", {}, { expiresAt: HOUR_AGO() }, 400],
    ["the invited address if it is cancelled", {}, { status: "canceled" }, 400],
  ])("is refused to %s", async (_name, user, invitation, status) => {
    const { id: userId, email, cookie } = await signInAs(user);
    const { id } = await createInvitation(test.prisma, { email, ...invitation });

    await view(id, cookie).expect((response) => expect(response.ok).toBe(false));
    await accept(id, cookie).expect(status);

    expect(await test.prisma.member.count({ where: { userId } })).toBe(0);
    expect(await test.prisma.auditLog.count({ where: { actorId: userId } })).toBe(0);
  });

  it("is audited with the member, the school and the role, but no email or token", async () => {
    const { id: userId, email, cookie } = await signInAs();
    const school = await createSchool(test.prisma);
    const { id } = await createInvitation(test.prisma, {
      email,
      organizationId: school.organizationId,
      role: "SCHOOL_ACCOUNTANT",
    });

    await accept(id, cookie).set("x-forwarded-for", "203.0.113.7, 10.0.0.1").expect(200);
    // Activating a school is not a new membership.
    await http()
      .post("/api/auth/organization/set-active")
      .set({ cookie, origin: "http://localhost:3000" })
      .send({ organizationId: school.organizationId })
      .expect(200);

    const member = await test.prisma.member.findFirstOrThrow({ where: { userId } });
    const entries = await test.prisma.auditLog.findMany({ where: { actorId: userId } });
    expect(entries).toEqual([
      {
        id: expect.any(String) as string,
        createdAt: expect.any(Date) as Date,
        actorId: userId,
        action: "member.join",
        entityType: "member",
        entityId: member.id,
        before: null,
        after: { schoolId: school.id, role: "SCHOOL_ACCOUNTANT" },
        ip: "203.0.113.7",
      },
    ]);
    for (const secret of [email, id]) expect(JSON.stringify(entries)).not.toContain(secret);
  });

  it("changes nothing when the audit entry cannot be written, and works afterwards", async () => {
    const { id: userId, email, cookie } = await signInAs();
    const { id } = await createInvitation(test.prisma, { email });

    await test.prisma.$executeRawUnsafe(
      `ALTER TABLE "audit_log" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
    );
    try {
      await accept(id, cookie).expect(500);
    } finally {
      await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" DROP CONSTRAINT "refuse_all"`);
    }

    expect(await test.prisma.member.count({ where: { userId } })).toBe(0);
    expect(await test.prisma.session.findFirstOrThrow({ where: { userId } })).toMatchObject({
      activeOrganizationId: null,
    });
    await accept(id, cookie).expect(200);
    expect(await test.prisma.auditLog.count({ where: { actorId: userId } })).toBe(1);
  });

  it("works only once", async () => {
    const { id: userId, email, cookie } = await signInAs();
    const { id } = await createInvitation(test.prisma, { email });
    await accept(id, cookie).expect(200);

    await accept(id, cookie).expect(400);

    expect(await test.prisma.member.count({ where: { userId } })).toBe(1);
  });
});

describe("a member of the school", () => {
  async function signInMember() {
    const { organizationId } = await createSchool(test.prisma);
    const user = await signInAs();
    await createMember(test.prisma, { organizationId, userId: user.id, role: "SCHOOL_ACCOUNTANT" });
    return { ...user, organizationId };
  }

  it("cannot accept another invitation to it", async () => {
    const { id: userId, email, cookie, organizationId } = await signInMember();
    const { id } = await createInvitation(test.prisma, { email, organizationId });

    for (const response of [await view(id, cookie), await accept(id, cookie)]) {
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: "SCHOOL_MEMBER_EXISTS" });
    }

    expect(await test.prisma.member.findMany({ where: { userId } })).toMatchObject([
      { role: "SCHOOL_ACCOUNTANT" },
    ]);
    expect(await test.prisma.auditLog.count({ where: { actorId: userId } })).toBe(0);
  });

  it("joins once when two invitations are accepted at the same moment", async () => {
    const { organizationId } = await createSchool(test.prisma);
    const { id: userId, email, cookie } = await signInAs();
    const invitations = [
      await createInvitation(test.prisma, { email, organizationId }),
      await createInvitation(test.prisma, { email, organizationId, role: "SCHOOL_ACCOUNTANT" }),
    ];

    const responses = await Promise.all(invitations.map(({ id }) => accept(id, cookie)));

    expect(responses.filter(({ ok }) => ok)).toHaveLength(1);
    expect(await test.prisma.member.count({ where: { userId } })).toBe(1);
    expect(await test.prisma.auditLog.count({ where: { actorId: userId } })).toBe(1);
  });

  it("has one row, whoever writes it", async () => {
    const { id: userId, organizationId } = await signInMember();

    await expect(
      test.prisma
        .$executeRaw`INSERT INTO "member" ("id", "organizationId", "userId", "role", "createdAt")
        VALUES ('test-second-row', ${organizationId}, ${userId}, 'SCHOOL_ADMIN', now())`,
    ).rejects.toThrow("member_organizationId_userId_key");
  });
});

describe("a new session", () => {
  const signInWithSchools = async (email: string, schools: number) => {
    const { id: userId } = await createUser(test.prisma, { email });
    const organizationIds: string[] = [];
    for (let count = 0; count < schools; count += 1) {
      const { organizationId } = await createSchool(test.prisma);
      await createMember(test.prisma, { organizationId, userId, role: "SCHOOL_ADMIN" });
      organizationIds.push(organizationId);
    }
    await signIn(test, email);
    const session = await test.prisma.session.findFirstOrThrow({ where: { userId } });
    return { organizationIds, activeOrganizationId: session.activeOrganizationId };
  };

  it("opens the only school of a member", async () => {
    const { organizationIds, activeOrganizationId } = await signInWithSchools("one@example.com", 1);

    expect(activeOrganizationId).toBe(organizationIds[0]);
  });

  it.each([
    ["a donor", "none@example.com", 0],
    ["a member of two schools, who chooses", "two@example.com", 2],
  ])("has no active school for %s", async (_name, email, schools) => {
    expect((await signInWithSchools(email, schools)).activeOrganizationId).toBeNull();
  });
});
