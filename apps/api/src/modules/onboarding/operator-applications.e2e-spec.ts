import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createApplication } from "../../../test/factories/application.factory";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { School, User } from "../../generated/prisma/client";

const NOTE = "წერილს ხელმოწერა აკლია.\nატვირთეთ ხელმოწერილი.";

let test: TestApp;
let operator: User;
let operatorCookie: string;

beforeAll(async () => {
  test = await createTestApp();
  operator = await createUser(test.prisma, { platformRole: "OPERATOR", twoFactorEnabled: true });
  operatorCookie = await cookieOf(operator, { twoFactorVerified: true });
});

beforeEach(async () => {
  await test.prisma.schoolApplication.deleteMany();
  await test.prisma.schoolSlug.deleteMany();
  await test.prisma.school.deleteMany();
  await test.prisma.organization.deleteMany();
  test.mail.sent.length = 0;
});

afterAll(() => test.app.close());

async function cookieOf({ id: userId }: User, session: object = {}) {
  return sessionCookie(await createSession(test.prisma, { userId, ...session }));
}

const get = (path = "", cookie = operatorCookie) =>
  request(test.app.getHttpServer()).get(`/api/v1/operator/applications${path}`).set({ cookie });
const post = (path: string, body: object = {}, cookie = operatorCookie) =>
  request(test.app.getHttpServer())
    .post(`/api/v1/operator/applications${path}`)
    .set({ cookie })
    .send(body);
const approve = (id: string) => post(`/${id}/approve`);
const reject = (id: string, reviewNote: string = NOTE) => post(`/${id}/reject`, { reviewNote });

const stored = (id: string) => test.prisma.schoolApplication.findUniqueOrThrow({ where: { id } });
const auditOf = (entityId: string) => test.prisma.auditLog.findMany({ where: { entityId } });
const mailTo = (address: string) => test.mail.sent.filter(({ to }) => to === address);

/** Everything that an approval creates. */
const created = async () => ({
  organizations: await test.prisma.organization.count(),
  schools: await test.prisma.school.count(),
  slugs: await test.prisma.schoolSlug.count(),
  invitations: await test.prisma.invitation.count(),
});
const NOTHING = { organizations: 0, schools: 0, slugs: 0, invitations: 0 };

/** Emails leave after the response, so a test for a missing one waits for a later one first. */
async function flushEmails() {
  const { id, contactEmail } = await createApplication(test.prisma);
  await reject(id).expect(200);
  await vi.waitFor(() => expect(mailTo(contactEmail)).toHaveLength(1));
}

describe("access", () => {
  async function schoolAdmin() {
    const user = await createUser(test.prisma);
    const { organizationId }: School = await createSchool(test.prisma);
    await createMember(test.prisma, { organizationId, userId: user.id, role: "SCHOOL_ADMIN" });
    return cookieOf(user, { activeOrganizationId: organizationId });
  }
  const visitors = [
    ["a guest", () => Promise.resolve(""), 401, "UNAUTHORIZED"],
    ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
    ["a school admin", schoolAdmin, 403, "FORBIDDEN"],
    ["an operator without 2FA", () => cookieOf(operator), 403, "TWO_FACTOR_REQUIRED"],
  ] as const;

  it.each(visitors)("is refused to %s on every endpoint", async (_name, signIn, status, code) => {
    const { id, authorizationLetterFileId } = await createApplication(test.prisma);
    const cookie = await signIn();

    const responses = [
      await get("", cookie),
      await get(`/${id}`, cookie),
      await post(`/${id}/approve`, {}, cookie),
      await post(`/${id}/reject`, { reviewNote: NOTE }, cookie),
    ];

    for (const response of responses) expect(response.body).toMatchObject({ status, code });
    expect(await stored(id)).toMatchObject({ status: "SUBMITTED" });
    expect(await auditOf(authorizationLetterFileId)).toEqual([]);
  });
});

describe("GET /operator/applications", () => {
  interface Page {
    items: { id: string }[];
    nextCursor: string | null;
  }
  const page = async (query: string) => (await get(query).expect(200)).body as Page;
  const ids = ({ items }: Page) => items.map(({ id }) => id);

  /** The newest first, as the list shows them. */
  async function createMany(count: number) {
    const applications = [];
    for (let day = count; day > 0; day -= 1) {
      const createdAt = new Date(Date.UTC(2027, 0, day));
      applications.push(await createApplication(test.prisma, { createdAt }));
    }
    return applications.map(({ id }) => id);
  }

  it("shows no contact details", async () => {
    const { id, schoolName, municipalityId, createdAt } = await createApplication(test.prisma);

    const response = await get().expect(200);

    const { nameKa } = await test.prisma.municipality.findUniqueOrThrow({
      where: { id: municipalityId },
    });
    expect(response.body).toEqual({
      items: [
        {
          id,
          status: "SUBMITTED",
          schoolName,
          municipality: { id: municipalityId, nameKa },
          createdAt: createdAt.toISOString(),
        },
      ],
      nextCursor: null,
    });
  });

  it("gives the newest first, page by page", async () => {
    const all = await createMany(5);

    const first = await page("?limit=2");
    const second = await page(`?limit=2&cursor=${first.nextCursor}`);
    const third = await page(`?limit=2&cursor=${second.nextCursor}`);

    expect([ids(first), ids(second), ids(third)]).toEqual([
      all.slice(0, 2),
      all.slice(2, 4),
      all.slice(4),
    ]);
    expect(third.nextCursor).toBeNull();
  });

  it("reads applications of the same moment once each", async () => {
    const createdAt = new Date();
    for (let i = 0; i < 4; i += 1) await createApplication(test.prisma, { createdAt });

    const first = await page("?limit=2");
    const second = await page(`?limit=2&cursor=${first.nextCursor}`);

    expect(new Set([...ids(first), ...ids(second)]).size).toBe(4);
  });

  it("filters by status", async () => {
    const submitted = await createApplication(test.prisma);
    const rejected = await createApplication(test.prisma, { status: "REJECTED" });

    expect(ids(await page("?status=SUBMITTED"))).toEqual([submitted.id]);
    expect(ids(await page("?status=REJECTED"))).toEqual([rejected.id]);
    expect(ids(await page("?status=APPROVED"))).toEqual([]);
  });

  it("skips nothing when applications are reviewed between two pages", async () => {
    const [first = "", second = "", third = "", fourth = ""] = await createMany(4);
    const { nextCursor } = await page("?status=SUBMITTED&limit=2");
    expect(nextCursor).toBe(third);
    for (const id of [first, second, third]) await reject(id).expect(200);

    const rest = await page(`?status=SUBMITTED&limit=2&cursor=${nextCursor}`);

    expect(ids(rest)).toEqual([fourth]);
  });

  it.each(["?status=OTHER", "?limit=0", "?limit=101", "?limit=x"])("refuses %s", async (query) => {
    const response = await get(query).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
  });
});

describe("GET /operator/applications/:id", () => {
  it("shows what the school sent, with a 5-minute link to the letter", async () => {
    const application = await createApplication(test.prisma, { contactPhone: "+995 000 00 00 00" });
    const { id, schoolName, registryCode, contactName, contactEmail, contactPhone } = application;

    const response = await get(`/${id}`).expect(200);

    const body = response.body as { letterUrl: string };
    expect(body).toMatchObject({
      id,
      status: "SUBMITTED",
      schoolName,
      municipality: { id: application.municipalityId },
      registryCode,
      contactName,
      contactEmail,
      contactPhone,
      reviewNote: null,
      reviewedAt: null,
    });
    const link = new URL(body.letterUrl);
    const { key } = await test.prisma.fileObject.findUniqueOrThrow({
      where: { id: application.authorizationLetterFileId },
    });
    expect(link.pathname.endsWith(`/${key}`)).toBe(true);
    expect(link.searchParams.get("X-Amz-Expires")).toBe("300");
  });

  it("records every link in the audit log", async () => {
    const { id, authorizationLetterFileId } = await createApplication(test.prisma);

    await get(`/${id}`).expect(200);
    await get(`/${id}`).expect(200);

    const entry = { actorId: operator.id, action: "file.view", entityType: "file" };
    expect(await auditOf(authorizationLetterFileId)).toMatchObject([entry, entry]);
  });

  it("knows no missing application", async () => {
    const response = await get("/missing").expect(404);

    expect(response.body).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("POST /operator/applications/:id/approve", () => {
  it("creates the school, its organization and an invitation for the contact", async () => {
    const application = await createApplication(test.prisma, {
      schoolName: "ქ. ტესტის №1 საჯარო სკოლა",
      contactEmail: "Contact@Example.com",
    });
    const { id, schoolName, registryCode, municipalityId } = application;
    const before = Date.now();

    const response = await approve(id).expect(200);

    expect(response.body).toEqual({ id, status: "APPROVED" });
    const slug = "k-testis-no1-sajaro-skola";
    const school = await test.prisma.school.findUniqueOrThrow({
      where: { registryCode },
      include: { slugs: true, organization: { include: { members: true, invitations: true } } },
    });
    expect(school).toMatchObject({ name: schoolName, municipalityId, slug, status: "ACTIVE" });
    expect(school.slugs).toMatchObject([{ slug }]);
    expect(school.organization).toMatchObject({ name: schoolName, slug });
    // The operator does not become a member.
    expect(school.organization.members).toEqual([]);
    expect(school.organization.invitations).toMatchObject([
      {
        email: "contact@example.com",
        role: "SCHOOL_ADMIN",
        status: "pending",
        inviterId: operator.id,
      },
    ]);
    const [invitation] = school.organization.invitations;
    expect(invitation?.id).toMatch(/^[a-zA-Z\d]{32}$/);
    const validHours = (Number(invitation?.expiresAt) - before) / (60 * 60 * 1_000);
    expect(validHours).toBeCloseTo(48, 1);
    const saved = await stored(id);
    expect(saved).toMatchObject({
      status: "APPROVED",
      schoolId: school.id,
      reviewedById: operator.id,
      reviewNote: null,
    });
    expect(Number(saved.reviewedAt)).toBeGreaterThanOrEqual(before);
  });

  it("sends the contact the invitation and the decision", async () => {
    const { id, contactEmail, schoolName } = await createApplication(test.prisma);

    await approve(id).expect(200);

    await vi.waitFor(() => expect(test.mail.sent).toHaveLength(2));
    const { id: token } = await test.prisma.invitation.findFirstOrThrow();
    const emails = Object.fromEntries(
      mailTo(contactEmail).map((mail) => [mail.subject, mail.html]),
    );
    expect(Object.keys(emails).sort()).toEqual(
      ["მოწვევა სკოლის პანელში", "სკოლის განაცხადი დამტკიცებულია"].sort(),
    );
    const invitation = emails["მოწვევა სკოლის პანელში"];
    expect(invitation).toContain(`href="http://localhost:3000/invite/${token}"`);
    for (const html of Object.values(emails)) expect(html).toContain(schoolName);
  });

  it("records the approval without personal data", async () => {
    const { id } = await createApplication(test.prisma);

    await approve(id).expect(200);

    const { schoolId } = await stored(id);
    expect(await auditOf(id)).toMatchObject([
      {
        actorId: operator.id,
        action: "school_application.approve",
        entityType: "school_application",
        before: { status: "SUBMITTED", schoolId: null },
        after: { status: "APPROVED", schoolId },
      },
    ]);
  });

  it("adds a number to a slug that a school has or once had", async () => {
    const other = await createSchool(test.prisma, { slug: "satesto-skola" });
    await test.prisma.schoolSlug.create({ data: { slug: "satesto-skola-2", schoolId: other.id } });
    const { id } = await createApplication(test.prisma, { schoolName: "სატესტო სკოლა" });

    await approve(id).expect(200);

    const { schoolId } = await stored(id);
    const school = await test.prisma.school.findUnique({
      where: { id: schoolId ?? "" },
      include: { slugs: true },
    });
    expect(school).toMatchObject({
      slug: "satesto-skola-3",
      slugs: [{ slug: "satesto-skola-3" }],
    });
  });

  it.each(["invitation", "school_slug", "audit_log"])(
    "leaves nothing behind when %s cannot be written",
    async (table) => {
      const { id, contactEmail } = await createApplication(test.prisma);
      await test.prisma.$executeRawUnsafe(
        `ALTER TABLE "${table}" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
      );
      try {
        await approve(id).expect(500);
      } finally {
        await test.prisma.$executeRawUnsafe(`ALTER TABLE "${table}" DROP CONSTRAINT "refuse_all"`);
      }

      expect(await created()).toEqual(NOTHING);
      expect(await stored(id)).toMatchObject({ status: "SUBMITTED", reviewedById: null });
      expect(await auditOf(id)).toEqual([]);
      await flushEmails();
      expect(mailTo(contactEmail)).toEqual([]);
    },
  );

  it("refuses a registry code that a school already has", async () => {
    const { registryCode } = await createSchool(test.prisma, { registryCode: "999999999" });
    const { id } = await createApplication(test.prisma, { registryCode });
    const before = await created();

    const response = await approve(id).expect(409);

    expect(response.body).toMatchObject({ code: "SCHOOL_ALREADY_EXISTS" });
    expect(await created()).toEqual(before);
    expect(await stored(id)).toMatchObject({ status: "SUBMITTED" });
  });

  it("approves an application once when two requests come together", async () => {
    const { id } = await createApplication(test.prisma);

    const responses = await Promise.all([approve(id), approve(id)]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await created()).toEqual({ organizations: 1, schools: 1, slugs: 1, invitations: 1 });
  });

  it("gives schools that are approved together their own slugs", async () => {
    const schoolName = "სატესტო სკოლა";
    const first = await createApplication(test.prisma, { schoolName });
    const second = await createApplication(test.prisma, { schoolName });

    await Promise.all([approve(first.id).expect(200), approve(second.id).expect(200)]);

    const slugs = await test.prisma.schoolSlug.findMany({ orderBy: { slug: "asc" } });
    expect(slugs.map(({ slug }) => slug)).toEqual(["satesto-skola", "satesto-skola-2"]);
  });

  it("creates one school of two applications with one registry code", async () => {
    const registryCode = "888888888";
    const first = await createApplication(test.prisma, { registryCode });
    const second = await createApplication(test.prisma, { registryCode });

    const responses = await Promise.all([approve(first.id), approve(second.id)]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    const refused = responses.find(({ status }) => status === 409);
    expect(refused?.body).toMatchObject({ code: "SCHOOL_ALREADY_EXISTS" });
    expect(await test.prisma.school.count()).toBe(1);
  });
});

describe("POST /operator/applications/:id/reject", () => {
  it("keeps the note and creates no school", async () => {
    const { id } = await createApplication(test.prisma);

    const response = await reject(id, `  ${NOTE} `).expect(200);

    expect(response.body).toEqual({ id, status: "REJECTED" });
    const saved = await stored(id);
    expect(saved).toMatchObject({
      status: "REJECTED",
      reviewNote: NOTE,
      reviewedById: operator.id,
      schoolId: null,
    });
    expect(saved.reviewedAt).not.toBeNull();
    expect(await created()).toEqual(NOTHING);
  });

  it("sends the contact the note, and no invitation", async () => {
    const { id, contactEmail } = await createApplication(test.prisma);

    await reject(id).expect(200);
    await flushEmails();

    const emails = mailTo(contactEmail);
    expect(emails.map(({ subject }) => subject)).toEqual(["სკოლის განაცხადი არ დამტკიცდა"]);
    expect(emails[0]?.html).toContain(NOTE.replaceAll("\n", "<br/>"));
  });

  it("records the rejection without the note", async () => {
    const { id } = await createApplication(test.prisma);

    await reject(id).expect(200);

    const entries = await auditOf(id);
    expect(entries).toMatchObject([
      {
        actorId: operator.id,
        action: "school_application.reject",
        before: { status: "SUBMITTED" },
        after: { status: "REJECTED" },
      },
    ]);
    expect(JSON.stringify(entries)).not.toContain("ხელმოწერა");
  });

  it.each(["", "  "])("needs a note, not %j", async (note) => {
    const { id } = await createApplication(test.prisma);

    const response = await reject(id, note).expect(400);

    expect(response.body).toMatchObject({
      code: "VALIDATION_FAILED",
      errors: [{ path: "reviewNote" }],
    });
    expect(await stored(id)).toMatchObject({ status: "SUBMITTED" });
  });
});

describe("an application that cannot be reviewed", () => {
  const actions = [
    ["approve", approve],
    ["reject", reject],
  ] as const;

  it.each(
    actions.flatMap(([name, act]) =>
      actions.map(([firstName, first]) => [name, firstName, first, act] as const),
    ),
  )("answers %s after %s that it was reviewed", async (_name, _firstName, first, act) => {
    const { id } = await createApplication(test.prisma);
    await first(id).expect(200);
    const [before, createdBefore] = [await stored(id), await created()];

    const response = await act(id).expect(409);

    expect(response.body).toMatchObject({ code: "APPLICATION_ALREADY_REVIEWED" });
    expect(await stored(id)).toEqual(before);
    expect(await created()).toEqual(createdBefore);
    expect(await auditOf(id)).toHaveLength(1);
  });

  it.each(actions)("cannot %s a missing one", async (_name, act) => {
    const response = await act("missing").expect(404);

    expect(response.body).toMatchObject({ code: "NOT_FOUND" });
  });
});
