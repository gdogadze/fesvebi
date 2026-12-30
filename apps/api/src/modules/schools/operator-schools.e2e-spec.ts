import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createInvitation } from "../../../test/factories/invitation.factory";
import { createMember } from "../../../test/factories/member.factory";
import { createMunicipality } from "../../../test/factories/municipality.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { School, User } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";

let test: TestApp;
let operator: User;
let operatorCookie: string;

beforeAll(async () => {
  test = await createTestApp();
  operator = await createUser(test.prisma, { platformRole: "OPERATOR", twoFactorEnabled: true });
  operatorCookie = await cookieOf(operator, { twoFactorVerified: true });
});

beforeEach(async () => {
  await test.prisma.schoolSlug.deleteMany();
  await test.prisma.school.deleteMany();
  await test.prisma.organization.deleteMany();
  test.mail.sent.length = 0;
});

afterAll(() => test.app.close());

async function cookieOf({ id: userId }: User, session: object = {}) {
  return sessionCookie(await createSession(test.prisma, { userId, ...session }));
}

/** A signed-in member of the school, which is active in the session. */
async function signInTo({ organizationId }: School, role: SchoolRole) {
  const user = await createUser(test.prisma);
  const { id } = await createMember(test.prisma, { organizationId, userId: user.id, role });
  const cookie = await cookieOf(user, { activeOrganizationId: organizationId });
  return { id, user, cookie };
}

type Method = "get" | "post" | "patch" | "delete";
const send = (method: Method, path: string, body?: object, cookie = operatorCookie) =>
  request(test.app.getHttpServer())[method](`/api/v1/${path}`).set({ cookie }).send(body);

const get = (path = "") => send("get", `operator/schools${path}`);
const patch = ({ id }: School, body: object) => send("patch", `operator/schools/${id}`, body);
const suspend = ({ id }: School) => send("post", `operator/schools/${id}/suspend`);
const reactivate = ({ id }: School) => send("post", `operator/schools/${id}/reactivate`);
const invite = ({ id }: School, body: object) =>
  send("post", `operator/schools/${id}/invitations`, body);
/** Invites an admin and gives the token of the link. */
const inviteToken = async (school: School, email: string) =>
  ((await invite(school, { email }).expect(201)).body as { id: string }).id;
const cancel = ({ id }: School, invitationId: string) =>
  send("delete", `operator/schools/${id}/invitations/${invitationId}`);
const accept = (invitationId: string, cookie: string) =>
  request(test.app.getHttpServer())
    .post("/api/auth/organization/accept-invitation")
    .set({ cookie, origin: "http://localhost:3000" })
    .send({ invitationId });

const stored = ({ id }: School) => test.prisma.school.findUniqueOrThrow({ where: { id } });
const auditOf = ({ id }: School) =>
  test.prisma.auditLog.findMany({ where: { entityId: id }, orderBy: { createdAt: "asc" } });
const membersOf = ({ organizationId }: School) =>
  test.prisma.member.findMany({ where: { organizationId } });
const invitationsTo = ({ organizationId }: School) =>
  test.prisma.invitation.findMany({ where: { organizationId } });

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
  const visitors = [
    ["a guest", () => Promise.resolve(""), 401, "UNAUTHORIZED"],
    ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
    [
      "the admin of the school",
      async (school: School) => (await signInTo(school, "SCHOOL_ADMIN")).cookie,
      403,
      "FORBIDDEN",
    ],
    ["an operator without 2FA", () => cookieOf(operator), 403, "TWO_FACTOR_REQUIRED"],
  ] as const;

  it.each(visitors)("is refused to %s on every endpoint", async (_name, signIn, status, code) => {
    const school = await createSchool(test.prisma);
    const { organizationId } = school;
    const invitation = await createInvitation(test.prisma, { email: newEmail(), organizationId });
    const cookie = await signIn(school);
    const path = `operator/schools/${school.id}`;

    const responses = [
      await send("get", "operator/schools", undefined, cookie),
      await send("get", path, undefined, cookie),
      await send("patch", path, { name: "სხვა სკოლა" }, cookie),
      await send("post", `${path}/suspend`, undefined, cookie),
      await send("post", `${path}/reactivate`, undefined, cookie),
      await send("post", `${path}/invitations`, { email: newEmail() }, cookie),
      await send("delete", `${path}/invitations/${invitation.id}`, undefined, cookie),
    ];

    for (const response of responses) expect(response.body).toMatchObject({ status, code });
    expect(await stored(school)).toEqual(school);
    expect(await invitationsTo(school)).toEqual([invitation]);
    expect(await auditOf(school)).toEqual([]);
  });

  it("finds no missing school", async () => {
    const missing = { id: "missing" } as School;

    for (const response of [
      await get("/missing"),
      await patch(missing, { name: "სხვა სკოლა" }),
      await suspend(missing),
      await reactivate(missing),
      await invite(missing, { email: newEmail() }),
      await cancel(missing, "missing"),
    ]) {
      expect(response.body).toMatchObject({ status: 404, code: "NOT_FOUND" });
    }
  });
});

describe("GET /operator/schools", () => {
  interface Page {
    items: { id: string }[];
    nextCursor: string | null;
  }
  const page = async (query: string) => (await get(query).expect(200)).body as Page;
  const ids = ({ items }: Page) => items.map(({ id }) => id);

  it("shows the newest first, page by page, without members", async () => {
    const schools: School[] = [];
    for (const day of [3, 2, 1]) {
      schools.push(
        await createSchool(test.prisma, { createdAt: new Date(Date.UTC(2027, 0, day)) }),
      );
    }
    const [newest, ...older] = schools as [School, ...School[]];

    const first = await page("?limit=1");
    const rest = await page(`?limit=2&cursor=${first.nextCursor}`);

    const { municipalityId } = newest;
    const municipality = await test.prisma.municipality.findUnique({
      where: { id: municipalityId },
    });
    expect(first.items).toEqual([
      {
        id: newest.id,
        status: "ACTIVE",
        name: newest.name,
        municipality,
        createdAt: newest.createdAt.toISOString(),
        hasUnverifiedRecipient: false,
      },
    ]);
    expect(ids(rest)).toEqual(older.map(({ id }) => id));
    expect(rest.nextCursor).toBeNull();
  });

  it("filters by status", async () => {
    const active = await createSchool(test.prisma);
    const suspended = await createSchool(test.prisma, { status: "SUSPENDED" });

    expect(ids(await page("?status=ACTIVE"))).toEqual([active.id]);
    expect(ids(await page("?status=SUSPENDED"))).toEqual([suspended.id]);
    expect(ids(await page(""))).toHaveLength(2);
  });

  it.each(["?status=OTHER", "?limit=0", "?limit=101"])("refuses %s", async (query) => {
    const response = await get(query).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
  });
});

describe("GET /operator/schools/:id", () => {
  it("shows the data, the members and the pending invitations of this school only", async () => {
    const school = await createSchool(test.prisma);
    const { organizationId } = school;
    const admin = await signInTo(school, "SCHOOL_ADMIN");
    const pending = await createInvitation(test.prisma, { email: newEmail(), organizationId });
    await createInvitation(test.prisma, { email: newEmail(), organizationId, status: "canceled" });
    await signInTo(await createSchool(test.prisma), "SCHOOL_ADMIN");
    await createInvitation(test.prisma, { email: newEmail() });

    const response = await get(`/${school.id}`).expect(200);

    expect(response.body).toMatchObject({
      id: school.id,
      status: "ACTIVE",
      name: school.name,
      slug: school.slug,
      registryCode: school.registryCode,
      municipality: { id: school.municipalityId },
      createdAt: school.createdAt.toISOString(),
    });
    expect(response.body).toHaveProperty("members", [
      { id: admin.id, name: "", email: admin.user.email, role: "SCHOOL_ADMIN", isSelf: false },
    ]);
    expect(response.body).toHaveProperty("invitations", [
      {
        id: pending.id,
        email: pending.email,
        role: "SCHOOL_ADMIN",
        expiresAt: pending.expiresAt.toISOString(),
      },
    ]);
  });
});

describe("PATCH /operator/schools/:id", () => {
  it("corrects the verified data and nothing else", async () => {
    const school = await createSchool(test.prisma);
    const { id: municipalityId, nameKa } = await createMunicipality(test.prisma);
    const verified = { name: "გასწორებული სკოლა", registryCode: "123456789" };

    const response = await patch(school, {
      ...verified,
      municipalityId,
      slug: "other-slug",
      status: "SUSPENDED",
      address: "სატესტო",
    }).expect(200);

    expect(response.body).toMatchObject({
      ...verified,
      municipality: { id: municipalityId, nameKa },
      slug: school.slug,
      status: "ACTIVE",
    });
    expect(await stored(school)).toEqual({ ...school, ...verified, municipalityId });
    expect(await test.prisma.schoolSlug.findMany({ where: { schoolId: school.id } })).toHaveLength(
      1,
    );
  });

  it("keeps the fields that were not sent", async () => {
    const school = await createSchool(test.prisma);

    await patch(school, { registryCode: "223456789" }).expect(200);

    expect(await stored(school)).toEqual({ ...school, registryCode: "223456789" });
    expect(
      await test.prisma.organization.findUnique({ where: { id: school.organizationId } }),
    ).toMatchObject({ name: school.name, slug: school.slug });
  });

  it("gives the new name to the school panel and to later invitations", async () => {
    const school = await createSchool(test.prisma);
    const { cookie } = await signInTo(school, "SCHOOL_ADMIN");
    const name = "ახალი სახელის სკოლა";

    await patch(school, { name }).expect(200);
    await invite(school, { email: newEmail() }).expect(201);

    const panel = await request(test.app.getHttpServer())
      .get("/api/auth/organization/list")
      .set({ cookie })
      .expect(200);
    expect(panel.body).toMatchObject([{ name, slug: school.slug }]);
    await vi.waitFor(() => expect(test.mail.sent).toHaveLength(1));
    expect(test.mail.sent[0]?.html).toContain(name);
  });

  it("refuses the registry code of another school", async () => {
    const { registryCode } = await createSchool(test.prisma, { registryCode: "323456789" });
    const school = await createSchool(test.prisma);

    const response = await patch(school, { registryCode, name: "სხვა სკოლა" }).expect(409);

    expect(response.body).toMatchObject({ code: "SCHOOL_ALREADY_EXISTS" });
    expect(await stored(school)).toEqual(school);
    expect(await auditOf(school)).toEqual([]);
  });

  it("refuses an unknown municipality", async () => {
    const school = await createSchool(test.prisma);

    const response = await patch(school, { municipalityId: "missing" }).expect(422);

    expect(response.body).toMatchObject({ code: "MUNICIPALITY_NOT_FOUND" });
    expect(await stored(school)).toEqual(school);
  });

  it.each([
    ["name", " "],
    ["registryCode", "12345"],
    ["municipalityId", ""],
  ])("refuses the %s %j", async (path, value) => {
    const school = await createSchool(test.prisma);

    const response = await patch(school, { [path]: value }).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path }] });
    expect(await stored(school)).toEqual(school);
  });
});

describe("POST /operator/schools/:id/invitations", () => {
  it("invites an admin, whatever role is asked for, and leaves the operator outside", async () => {
    const school = await createSchool(test.prisma);
    const email = newEmail();

    const response = await invite(school, { email, role: "SCHOOL_ACCOUNTANT" }).expect(201);

    const [invitation] = await invitationsTo(school);
    expect(invitation).toMatchObject({ email, role: "SCHOOL_ADMIN", inviterId: operator.id });
    expect(response.body).toEqual({
      id: invitation?.id,
      email,
      role: "SCHOOL_ADMIN",
      expiresAt: invitation?.expiresAt.toISOString(),
    });
    expect(await membersOf(school)).toEqual([]);
    await vi.waitFor(() => expect(test.mail.sent).toHaveLength(1));
    const [message] = test.mail.sent;
    expect(message).toMatchObject({ to: email, subject: "მოწვევა სკოლის პანელში" });
    expect(message?.html).toContain(`href="http://localhost:3000/invite/${invitation?.id}"`);
    const invited = await createUser(test.prisma, { email });
    await accept(invitation?.id ?? "", await cookieOf(invited)).expect(200);
    expect(await membersOf(school)).toMatchObject([{ userId: invited.id, role: "SCHOOL_ADMIN" }]);
  });

  it("refuses a member and an address with a pending invitation", async () => {
    const school = await createSchool(test.prisma);
    const { user } = await signInTo(school, "SCHOOL_ACCOUNTANT");
    const email = newEmail();
    await invite(school, { email }).expect(201);

    const member = await invite(school, { email: user.email }).expect(409);
    const pending = await invite(school, { email: email.toUpperCase() }).expect(409);

    expect(member.body).toMatchObject({ code: "SCHOOL_MEMBER_EXISTS" });
    expect(pending.body).toMatchObject({ code: "INVITATION_ALREADY_PENDING" });
    expect(await invitationsTo(school)).toHaveLength(1);
  });

  it("refuses a wrong address", async () => {
    const response = await invite(await createSchool(test.prisma), { email: "wrong" }).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path: "email" }] });
  });

  it("sends the email only after the invitation is saved", async () => {
    const school = await createSchool(test.prisma);

    await refuseAudit(() => invite(school, { email: newEmail() }).expect(500));

    expect(await invitationsTo(school)).toEqual([]);
    // Emails leave after the response, so a later one shows that the first was never sent.
    const later = newEmail();
    await invite(school, { email: later }).expect(201);
    await vi.waitFor(() => expect(test.mail.sent).toHaveLength(1));
    expect(test.mail.sent[0]?.to).toBe(later);
  });
});

describe("DELETE /operator/schools/:id/invitations/:invitationId", () => {
  it("makes the link useless", async () => {
    const school = await createSchool(test.prisma);
    const invited = await createUser(test.prisma);
    const { email } = invited;
    const { organizationId } = school;
    const { id } = await createInvitation(test.prisma, { email, organizationId });

    await cancel(school, id).expect(204);

    await accept(id, await cookieOf(invited)).expect(400);
    expect(await membersOf(school)).toEqual([]);
    expect((await get(`/${school.id}`)).body).toMatchObject({ invitations: [] });
    const repeated = await cancel(school, id).expect(404);
    expect(repeated.body).toMatchObject({ code: "INVITATION_NOT_FOUND" });
  });

  it("does not reach an invitation through another school", async () => {
    const invitation = await createInvitation(test.prisma, { email: newEmail() });
    const other = await createSchool(test.prisma);

    await cancel(other, invitation.id).expect(404);

    expect(await test.prisma.invitation.findUnique({ where: { id: invitation.id } })).toEqual(
      invitation,
    );
  });
});

describe("a suspended school", () => {
  /** Every endpoint with which the members change their school. None is allowed by §9.11. */
  function changes(memberId: string, invitationId: string) {
    const logo = { purpose: "SCHOOL_LOGO", mimeType: "image/png", size: 1 };
    return [
      ["patch", "school", { address: "სატესტო" }, 200],
      ["post", "school/invitations", { email: newEmail(), role: "SCHOOL_ADMIN" }, 201],
      ["delete", `school/invitations/${invitationId}`, undefined, 204],
      ["delete", `school/members/${memberId}`, undefined, 204],
      ["post", "files/presign", logo, 201],
    ] as const;
  }

  it("is only read by its members until it is reactivated", async () => {
    const school = await createSchool(test.prisma);
    const { organizationId } = school;
    const { cookie } = await signInTo(school, "SCHOOL_ADMIN");
    const accountant = await signInTo(school, "SCHOOL_ACCOUNTANT");
    const invitation = await createInvitation(test.prisma, { email: newEmail(), organizationId });
    const all = changes(accountant.id, invitation.id);

    const suspended = await suspend(school).expect(200);

    expect(suspended.body).toMatchObject({ id: school.id, status: "SUSPENDED" });
    for (const [method, path, body] of all) {
      const response = await send(method, path, body, cookie).expect(403);
      expect(response.body).toMatchObject({ code: "SCHOOL_SUSPENDED" });
    }
    for (const reader of [cookie, accountant.cookie]) {
      const profile = await send("get", "school", undefined, reader).expect(200);
      expect(profile.body).toMatchObject({ name: school.name, status: "SUSPENDED" });
    }
    await send("get", "school/members", undefined, cookie).expect(200);
    expect(await stored(school)).toEqual({ ...school, status: "SUSPENDED" });
    expect(await membersOf(school)).toHaveLength(2);
    expect(await invitationsTo(school)).toEqual([invitation]);

    const reactivated = await reactivate(school).expect(200);

    expect(reactivated.body).toMatchObject({ id: school.id, status: "ACTIVE" });
    for (const [method, path, body, status] of all) {
      await send(method, path, body, cookie).expect(status);
    }
  });

  it("changes no other school", async () => {
    const other = await createSchool(test.prisma);
    const { cookie } = await signInTo(other, "SCHOOL_ADMIN");

    await suspend(await createSchool(test.prisma)).expect(200);

    expect(await stored(other)).toEqual(other);
    await send("patch", "school", { address: "სატესტო" }, cookie).expect(200);
  });

  it("can be corrected by the operator and gets an admin again", async () => {
    const school = await createSchool(test.prisma, { status: "SUSPENDED" });
    const invited = await createUser(test.prisma);

    await patch(school, { registryCode: "423456789" }).expect(200);
    await cancel(school, await inviteToken(school, newEmail())).expect(204);
    const token = await inviteToken(school, invited.email);

    await accept(token, await cookieOf(invited)).expect(200);
    expect(await membersOf(school)).toMatchObject([{ userId: invited.id }]);
  });
});

describe("the audit log", () => {
  it("records every action without the address, the token and the name", async () => {
    const school = await createSchool(test.prisma);
    const { id: municipalityId } = await createMunicipality(test.prisma);
    const email = newEmail();
    const name = "TEST-NAME";

    await patch(school, { name, registryCode: "523456789", municipalityId }).expect(200);
    const token = await inviteToken(school, email);
    await cancel(school, token).expect(204);
    await suspend(school).expect(200);
    await reactivate(school).expect(200);

    const entries = await auditOf(school);
    const { registryCode, municipalityId: oldMunicipalityId } = school;
    const entry = { actorId: operator.id, entityType: "school" };
    expect(entries).toMatchObject([
      {
        ...entry,
        action: "school.update",
        before: { registryCode, municipalityId: oldMunicipalityId },
        after: { registryCode: "523456789", municipalityId },
      },
      { ...entry, action: "member.invite", before: null, after: { role: "SCHOOL_ADMIN" } },
      { ...entry, action: "invitation.cancel", before: { role: "SCHOOL_ADMIN" }, after: null },
      {
        ...entry,
        action: "school.suspend",
        before: { status: "ACTIVE" },
        after: { status: "SUSPENDED" },
      },
      {
        ...entry,
        action: "school.reactivate",
        before: { status: "SUSPENDED" },
        after: { status: "ACTIVE" },
      },
    ]);
    for (const secret of [email, token, name]) {
      expect(JSON.stringify(entries)).not.toContain(secret);
    }
  });

  it("records a suspension once when it is repeated", async () => {
    const school = await createSchool(test.prisma);

    await reactivate(school).expect(200);
    await Promise.all([suspend(school).expect(200), suspend(school).expect(200)]);

    expect((await auditOf(school)).map(({ action }) => action)).toEqual(["school.suspend"]);
  });

  it("stops every change when its entry cannot be written", async () => {
    const school = await createSchool(test.prisma);
    const { organizationId } = school;
    const invitation = await createInvitation(test.prisma, { email: newEmail(), organizationId });

    await refuseAudit(async () => {
      await patch(school, { name: "სხვა სკოლა" }).expect(500);
      await suspend(school).expect(500);
      await cancel(school, invitation.id).expect(500);
    });

    expect(await stored(school)).toEqual(school);
    expect(await invitationsTo(school)).toEqual([invitation]);
  });
});
