import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createInvitation } from "../../../test/factories/invitation.factory";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { School } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp();
});

beforeEach(() => {
  test.mail.sent.length = 0;
});

afterAll(() => test.app.close());

/** A signed-in member of a school, by default of a new one, which is active in the session. */
async function signInToSchool(role: SchoolRole, existing?: School) {
  const school = existing ?? (await createSchool(test.prisma));
  const { organizationId } = school;
  const { id: userId, email } = await createUser(test.prisma);
  const { id: memberId } = await createMember(test.prisma, { organizationId, userId, role });
  const session = await createSession(test.prisma, {
    userId,
    activeOrganizationId: organizationId,
  });
  return { school, userId, email, memberId, cookie: await sessionCookie(session) };
}

const http = () => request(test.app.getHttpServer());
const list = (cookie = "") => http().get("/api/v1/school/members").set({ cookie });
const remove = (id: string, cookie = "") =>
  http().delete(`/api/v1/school/members/${id}`).set({ cookie });
const invite = (body: object, cookie = "") =>
  http().post("/api/v1/school/invitations").set({ cookie }).send(body);
const cancel = (id: string, cookie = "") =>
  http().delete(`/api/v1/school/invitations/${id}`).set({ cookie });
const accept = (invitationId: string, cookie: string) =>
  http()
    .post("/api/auth/organization/accept-invitation")
    .set({ cookie, origin: "http://localhost:3000" })
    .send({ invitationId });

const membersOf = ({ organizationId }: School) =>
  test.prisma.member.findMany({ where: { organizationId }, orderBy: { createdAt: "asc" } });
const invitationsTo = ({ organizationId }: School) =>
  test.prisma.invitation.findMany({ where: { organizationId } });
const auditBy = (actorId: string) => test.prisma.auditLog.findMany({ where: { actorId } });

let sequence = 0;
/** An address that nobody has yet. */
function newEmail(): string {
  sequence += 1;
  return `invited-${sequence}@example.com`;
}

async function refuseAudit(work: () => Promise<unknown>) {
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "audit_log" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
  );
  try {
    await work();
  } finally {
    await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" DROP CONSTRAINT "refuse_all"`);
  }
}

describe("access", () => {
  async function donor() {
    const { id: userId } = await createUser(test.prisma);
    return sessionCookie(await createSession(test.prisma, { userId }));
  }
  const accountantOf = async (school: School) =>
    (await signInToSchool("SCHOOL_ACCOUNTANT", school)).cookie;

  it.each([
    ["a guest", () => Promise.resolve(""), 401, "UNAUTHORIZED"],
    ["a donor", donor, 403, "FORBIDDEN"],
    ["the accountant of the school", accountantOf, 403, "FORBIDDEN"],
  ] as const)("is refused to %s", async (_name, signIn, status, code) => {
    const { school, memberId } = await signInToSchool("SCHOOL_ADMIN");
    const { organizationId } = school;
    const invitation = await createInvitation(test.prisma, { email: newEmail(), organizationId });
    const cookie = await signIn(school);
    const members = await membersOf(school);

    for (const response of [
      await list(cookie),
      await invite({ email: newEmail(), role: "SCHOOL_ADMIN" }, cookie),
      await cancel(invitation.id, cookie),
      await remove(memberId, cookie),
    ]) {
      expect(response.body).toMatchObject({ status, code });
    }

    expect(await membersOf(school)).toEqual(members);
    expect(await invitationsTo(school)).toEqual([invitation]);
  });

  it("does not show or change another school", async () => {
    const other = await signInToSchool("SCHOOL_ADMIN");
    await signInToSchool("SCHOOL_ADMIN", other.school);
    const { organizationId } = other.school;
    const invitation = await createInvitation(test.prisma, { email: newEmail(), organizationId });
    const members = await membersOf(other.school);
    const { school, userId, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const named = { schoolId: other.school.id, organizationId };

    const listed = await list(cookie).query(named).expect(200);
    const removal = await remove(other.memberId, cookie).query(named).expect(404);
    const cancellation = await cancel(invitation.id, cookie).query(named).expect(404);
    await invite({ ...named, email: newEmail(), role: "SCHOOL_ADMIN" }, cookie).expect(201);

    expect(listed.body).toMatchObject({ members: [{ isSelf: true }], invitations: [] });
    // The same answers as for something that does not exist.
    expect(removal.body).toEqual((await remove("unknown", cookie)).body);
    expect(cancellation.body).toEqual((await cancel("unknown", cookie)).body);
    expect(await membersOf(other.school)).toEqual(members);
    expect(await invitationsTo(other.school)).toEqual([invitation]);
    expect(await invitationsTo(school)).toHaveLength(1);
    expect((await auditBy(userId)).map(({ action }) => action)).toEqual(["member.invite"]);
  });

  it("does not go through the endpoints of Better Auth", async () => {
    const { school } = await signInToSchool("SCHOOL_ADMIN");
    const { organizationId } = school;
    const { cookie } = await signInToSchool("SCHOOL_ACCOUNTANT", school);
    const auth = "/api/auth/organization";

    for (const path of ["list-members", "list-invitations", "get-full-organization"]) {
      await http().get(`${auth}/${path}`).query({ organizationId }).set({ cookie }).expect(404);
    }
    // Not even those that are only about the invitations to oneself.
    const { email } = await test.prisma.user.findFirstOrThrow({
      where: { members: { some: { organizationId, role: "SCHOOL_ACCOUNTANT" } } },
    });
    const { id } = await createInvitation(test.prisma, { email });
    await http().get(`${auth}/get-invitation`).query({ id }).set({ cookie }).expect(404);
    await http().get(`${auth}/list-user-invitations`).set({ cookie }).expect(404);
    await http()
      .post(`${auth}/reject-invitation`)
      .set({ cookie, origin: "http://localhost:3000" })
      .send({ invitationId: id })
      .expect(404);
    await http()
      .post(`${auth}/leave`)
      .set({ cookie, origin: "http://localhost:3000" })
      .send({ organizationId })
      .expect(404);

    expect(await membersOf(school)).toHaveLength(2);
  });
});

describe("GET /school/members", () => {
  it("shows the members and the invitations that can still be accepted", async () => {
    const admin = await signInToSchool("SCHOOL_ADMIN");
    const accountant = await signInToSchool("SCHOOL_ACCOUNTANT", admin.school);
    await test.prisma.user.update({
      where: { id: accountant.userId },
      data: { name: "TEST-NAME" },
    });
    const { organizationId } = admin.school;
    const invited = (overrides: object) =>
      createInvitation(test.prisma, { email: newEmail(), organizationId, ...overrides });
    const pending = await invited({ role: "SCHOOL_ACCOUNTANT" });
    await invited({ status: "accepted" });
    await invited({ status: "canceled" });
    await invited({ expiresAt: new Date(Date.now() - 1_000) });

    await list(admin.cookie).expect(200, {
      members: [
        {
          id: admin.memberId,
          name: "",
          email: admin.email,
          role: "SCHOOL_ADMIN",
          isSelf: true,
        },
        {
          id: accountant.memberId,
          name: "TEST-NAME",
          email: accountant.email,
          role: "SCHOOL_ACCOUNTANT",
          isSelf: false,
        },
      ],
      invitations: [
        {
          id: pending.id,
          email: pending.email,
          role: "SCHOOL_ACCOUNTANT",
          expiresAt: pending.expiresAt.toISOString(),
        },
      ],
    });
  });
});

describe("POST /school/invitations", () => {
  it.each(["SCHOOL_ACCOUNTANT", "SCHOOL_ADMIN"] as const)(
    "sends a link that makes the invited person a %s",
    async (role) => {
      const { school, userId: inviterId, cookie } = await signInToSchool("SCHOOL_ADMIN");
      const email = newEmail();

      const response = await invite({ email: email.toUpperCase(), role }, cookie).expect(201);

      const [invitation] = await invitationsTo(school);
      expect(invitation).toMatchObject({ email, role, inviterId, status: "pending" });
      expect(response.body).toEqual({
        id: invitation?.id,
        email,
        role,
        expiresAt: invitation?.expiresAt.toISOString(),
      });
      await vi.waitFor(() => expect(test.mail.sent).toHaveLength(1));
      const [message] = test.mail.sent;
      expect(message?.to).toBe(email);
      expect(message?.html).toContain(school.name);
      const token = /href="http:\/\/localhost:3000\/invite\/([^"]+)"/.exec(message?.html ?? "");
      const { id: userId } = await createUser(test.prisma, { email });
      const invited = await sessionCookie(await createSession(test.prisma, { userId }));
      await accept(token?.[1] ?? "", invited).expect(200);
      expect(await membersOf(school)).toMatchObject([{ userId: inviterId }, { userId, role }]);
    },
  );

  it.each([
    ["email", "not-an-email"],
    ["role", "OPERATOR"],
    ["role", undefined],
  ])("refuses the %s %j", async (path, value) => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const valid = { email: newEmail(), role: "SCHOOL_ADMIN" };

    const response = await invite({ ...valid, [path]: value }, cookie).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path }] });
    expect(await invitationsTo(school)).toEqual([]);
  });

  it("refuses a member of the school, but not one of another school", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { email } = await signInToSchool("SCHOOL_ACCOUNTANT", school);
    const { email: elsewhere } = await signInToSchool("SCHOOL_ACCOUNTANT");
    const role = "SCHOOL_ADMIN";

    const response = await invite({ email: email.toUpperCase(), role }, cookie).expect(409);
    await invite({ email: elsewhere, role }, cookie).expect(201);

    expect(response.body).toMatchObject({ code: "SCHOOL_MEMBER_EXISTS" });
    expect(await invitationsTo(school)).toMatchObject([{ email: elsewhere }]);
  });

  it("refuses an address until its invitation is cancelled or expires", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const invited = { email: newEmail(), role: "SCHOOL_ACCOUNTANT" };
    const first = await invite(invited, cookie).expect(201);

    const response = await invite({ ...invited, role: "SCHOOL_ADMIN" }, cookie).expect(409);
    expect(response.body).toMatchObject({ code: "INVITATION_ALREADY_PENDING" });
    await cancel((first.body as { id: string }).id, cookie).expect(204);
    await invite(invited, cookie).expect(201);
    await test.prisma.invitation.updateMany({
      where: { organizationId: school.organizationId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await invite(invited, cookie).expect(201);

    expect(await invitationsTo(school)).toHaveLength(3);
  });

  it("creates one invitation when an address is invited twice at the same moment", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const email = newEmail();

    const responses = await Promise.all(
      ["SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT"].map((role) => invite({ email, role }, cookie)),
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await invitationsTo(school)).toHaveLength(1);
  });
});

describe("DELETE /school/invitations/:id", () => {
  it("makes the link useless", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { id: userId, email } = await createUser(test.prisma);
    const invited = await sessionCookie(await createSession(test.prisma, { userId }));
    const { organizationId } = school;
    const { id } = await createInvitation(test.prisma, { email, organizationId });

    await cancel(id, cookie).expect(204);

    await accept(id, invited).expect(400);
    const viewed = await http()
      .get("/api/v1/invitation")
      .query({ token: id })
      .set({ cookie: invited })
      .expect(404);
    expect(viewed.body).toMatchObject({ code: "INVITATION_NOT_FOUND" });
    expect(await membersOf(school)).toHaveLength(1);
    expect((await list(cookie)).body).toMatchObject({ invitations: [] });
    await cancel(id, cookie).expect(404);
  });

  it("says when the invitation was accepted meanwhile", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { organizationId } = school;
    const accepted = { email: newEmail(), organizationId, status: "accepted" };
    const { id } = await createInvitation(test.prisma, accepted);

    const response = await cancel(id, cookie).expect(409);

    expect(response.body).toMatchObject({ code: "INVITATION_ALREADY_ACCEPTED" });
    expect(await invitationsTo(school)).toMatchObject([{ status: "accepted" }]);
  });
});

describe("DELETE /school/members/:id", () => {
  it("ends the access of the member at once, in the session that is open", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const removed = await signInToSchool("SCHOOL_ACCOUNTANT", school);
    const profile = () => http().get("/api/v1/school").set({ cookie: removed.cookie });
    await profile().expect(200);

    await remove(removed.memberId, cookie).expect(204);

    const { body } = (await profile().expect(403)) as { body: object };
    expect(body).toMatchObject({ code: "FORBIDDEN" });
    // The session still names the school, and still that gives no access.
    const session = await test.prisma.session.findFirstOrThrow({
      where: { userId: removed.userId },
    });
    expect(session.activeOrganizationId).toBe(school.organizationId);
    expect(await membersOf(school)).toHaveLength(1);
    await remove(removed.memberId, cookie).expect(404);
  });

  it("lets an admin leave when another one stays", async () => {
    const { school, memberId, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { userId } = await signInToSchool("SCHOOL_ADMIN", school);

    await remove(memberId, cookie).expect(204);

    expect(await membersOf(school)).toMatchObject([{ userId }]);
    await list(cookie).expect(403);
  });

  it("keeps the last admin", async () => {
    const { school, userId, memberId, cookie } = await signInToSchool("SCHOOL_ADMIN");
    await signInToSchool("SCHOOL_ACCOUNTANT", school);

    const response = await remove(memberId, cookie).expect(409);

    expect(response.body).toMatchObject({ code: "LAST_SCHOOL_ADMIN" });
    expect(await membersOf(school)).toHaveLength(2);
    expect(await auditBy(userId)).toEqual([]);
  });

  it("keeps one of two admins who remove each other at the same moment", async () => {
    // One round could pass by luck, when the requests happen to run one after the other.
    for (let round = 0; round < 5; round += 1) {
      const first = await signInToSchool("SCHOOL_ADMIN");
      const second = await signInToSchool("SCHOOL_ADMIN", first.school);

      const responses = await Promise.all([
        remove(second.memberId, first.cookie),
        remove(first.memberId, second.cookie),
      ]);

      const statuses = responses.map(({ status }) => status).sort();
      // 403 when the second request starts after the first one has ended.
      expect([
        [204, 403],
        [204, 409],
      ]).toContainEqual(statuses);
      expect(await membersOf(first.school)).toMatchObject([{ role: "SCHOOL_ADMIN" }]);
    }
  });
});

describe("the audit log", () => {
  it("records every change without the address and the token", async () => {
    const admin = await signInToSchool("SCHOOL_ADMIN");
    const accountant = await signInToSchool("SCHOOL_ACCOUNTANT", admin.school);
    const { id: schoolId } = admin.school;
    const email = newEmail();

    const created = await invite({ email, role: "SCHOOL_ADMIN" }, admin.cookie).expect(201);
    const { id: token } = created.body as { id: string };
    await cancel(token, admin.cookie).expect(204);
    await remove(accountant.memberId, admin.cookie).expect(204);

    const entries = await test.prisma.auditLog.findMany({
      where: { actorId: admin.userId },
      orderBy: { createdAt: "asc" },
    });
    expect(entries).toMatchObject([
      {
        action: "member.invite",
        entityType: "school",
        entityId: schoolId,
        before: null,
        after: { role: "SCHOOL_ADMIN" },
      },
      {
        action: "invitation.cancel",
        entityType: "school",
        entityId: schoolId,
        before: { role: "SCHOOL_ADMIN" },
        after: null,
      },
      {
        action: "member.remove",
        entityType: "member",
        entityId: accountant.memberId,
        before: { schoolId, userId: accountant.userId, role: "SCHOOL_ACCOUNTANT" },
        after: null,
      },
    ]);
    for (const secret of [email, accountant.email, token]) {
      expect(JSON.stringify(entries)).not.toContain(secret);
    }
  });

  it("stops every change when its entry cannot be written", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { memberId } = await signInToSchool("SCHOOL_ACCOUNTANT", school);
    const { organizationId } = school;
    const invitation = await createInvitation(test.prisma, { email: newEmail(), organizationId });

    await refuseAudit(async () => {
      await invite({ email: newEmail(), role: "SCHOOL_ADMIN" }, cookie).expect(500);
      await cancel(invitation.id, cookie).expect(500);
      await remove(memberId, cookie).expect(500);
    });

    expect(await invitationsTo(school)).toEqual([invitation]);
    expect(await membersOf(school)).toHaveLength(2);
    expect(test.mail.sent).toEqual([]);
  });
});
