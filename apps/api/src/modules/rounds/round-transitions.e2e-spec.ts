import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { RevalidationService } from "../../common/revalidation/revalidation.service";
import type { RecipientEntity, Round, School, User } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";
import { RoundsService } from "./rounds.service";

const DAY_MS = 24 * 60 * 60 * 1000;
const REASON = "TEST-REASON";

let test: TestApp;
let revalidate: MockInstance<RevalidationService["revalidate"]>;
let operator: User;
let operatorCookie: string;
let school: School;
let programId: string;
let recipient: RecipientEntity;
let admin: User;
let adminCookie: string;

beforeAll(async () => {
  test = await createTestApp();
  revalidate = vi.spyOn(test.app.get(RevalidationService), "revalidate").mockResolvedValue();
  operator = await createUser(test.prisma, { platformRole: "OPERATOR", twoFactorEnabled: true });
  operatorCookie = await cookieOf(operator, { twoFactorVerified: true });
});

beforeEach(async () => {
  school = await createSchool(test.prisma);
  programId = (await createProgram(test.prisma, { schoolId: school.id })).id;
  recipient = await createRecipient(test.prisma, { schoolId: school.id, verifiedAt: new Date() });
  admin = await createUser(test.prisma);
  adminCookie = await joinAs(admin, "SCHOOL_ADMIN");
  test.mail.sent.length = 0;
  revalidate.mockClear();
});

afterAll(() => test.app.close());

async function cookieOf({ id: userId }: User, session: object = {}) {
  return sessionCookie(await createSession(test.prisma, { userId, ...session }));
}

async function joinAs(user: User, role: SchoolRole, { organizationId } = school) {
  await createMember(test.prisma, { organizationId, userId: user.id, role });
  return cookieOf(user, { activeOrganizationId: organizationId });
}

const accountant = async () => joinAs(await createUser(test.prisma), "SCHOOL_ACCOUNTANT");

const move = (path: string, cookie: string, body: object) =>
  request(test.app.getHttpServer()).post(`/api/v1/${path}`).set({ cookie }).send(body);
const bySchool = (id: string, to: RoundStatus, reason?: string, cookie = adminCookie) =>
  move(`school/rounds/${id}/transitions`, cookie, { to, reason });
const byOperator = (id: string, to: RoundStatus, reason?: string, cookie = operatorCookie) =>
  move(`operator/rounds/${id}/transitions`, cookie, { to, reason });

const stored = (id: string) => test.prisma.round.findUniqueOrThrow({ where: { id } });
const auditOf = (id: string) => test.prisma.auditLog.findMany({ where: { entityId: id } });

const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);
const firstMoment = (days: number) => firstDayCodec.decode(firstDayCodec.encode(inDays(days)));
const lastMoment = (days: number) => lastDayCodec.decode(lastDayCodec.encode(inDays(days)));

/** A round with complete terms that starts today. */
function createFullRound(overrides: Partial<Round> = {}): Promise<Round> {
  return createRound(test.prisma, {
    programId,
    goalTetri: 100000n,
    minScholarshipNetTetri: 50000n,
    selectionCriteria: "TEST-CRITERIA",
    eligibleGroup: "TEST-GROUP",
    allocationRule: "TEST-ALLOCATION",
    taxNote: "TEST-TAX",
    refundPolicy: "TEST-REFUND",
    feePolicy: "TEST-FEE",
    fundraisingStartsAt: firstMoment(0),
    fundraisingEndsAt: lastMoment(30),
    disbursementDeadline: lastMoment(60),
    carryoverDeadline: lastMoment(90),
    recipientId: recipient.id,
    disburserId: recipient.id,
    ...overrides,
  });
}

/** Refused, and nothing was saved. */
async function expectRefused(
  round: Round,
  response: Promise<{ body: unknown }>,
  problem: { status: number; code: string; errors?: unknown },
) {
  expect((await response).body).toMatchObject(problem);
  expect(await stored(round.id)).toEqual(round);
  expect(await auditOf(round.id)).toEqual([]);
}

const NOT_ALLOWED = { status: 409, code: "ROUND_TRANSITION_NOT_ALLOWED" };
/** Exactly this condition: `toMatchObject` also compares the length of the list. */
const conditionNotMet = (path: string, code: string) => ({
  status: 409,
  code: "ROUND_TRANSITION_CONDITION_NOT_MET",
  errors: [{ path, code }],
});

describe("access", () => {
  it.each([
    ["a guest", () => "", 401, "UNAUTHORIZED"],
    ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
  ])("is refused to %s", async (_name, signIn, status, code) => {
    const round = await createFullRound();
    const cookie = await signIn();

    await expectRefused(round, bySchool(round.id, "IN_REVIEW", undefined, cookie), {
      status,
      code,
    });
    await expectRefused(round, byOperator(round.id, "CANCELLED", REASON, cookie), {
      status,
      code,
    });
  });

  it("of a school does not reach the round of another school or the operator's endpoint", async () => {
    const other = await createSchool(test.prisma);
    const { id } = await createProgram(test.prisma, { schoolId: other.id });
    const round = await createFullRound({ programId: id });

    const response = await bySchool(round.id, "IN_REVIEW").expect(404);

    expect(response.body).toEqual((await bySchool("missing", "IN_REVIEW")).body);
    await expectRefused(round, bySchool(round.id, "IN_REVIEW"), { status: 404, code: "NOT_FOUND" });
    await expectRefused(round, byOperator(round.id, "CANCELLED", REASON, adminCookie), {
      status: 403,
      code: "FORBIDDEN",
    });
    await byOperator("missing", "CANCELLED", REASON).expect(404);
  });

  it("lets the school admin neither decide about a round nor resume or cancel it", async () => {
    const inReview = await createFullRound({ status: "IN_REVIEW" });
    const ready = await createFullRound({ number: 2, status: "READY" });
    const suspended = await createFullRound({
      number: 3,
      status: "SUSPENDED",
      statusBeforeSuspend: "READY",
    });

    await expectRefused(inReview, bySchool(inReview.id, "READY"), NOT_ALLOWED);
    await expectRefused(inReview, bySchool(inReview.id, "DRAFT", REASON), NOT_ALLOWED);
    await expectRefused(ready, bySchool(ready.id, "DRAFT", REASON), NOT_ALLOWED);
    await expectRefused(suspended, bySchool(suspended.id, "READY"), NOT_ALLOWED);
    for (const round of [inReview, ready, suspended]) {
      await expectRefused(round, bySchool(round.id, "CANCELLED", REASON), NOT_ALLOWED);
    }
  });

  it("lets the accountant not submit, start, stop or suspend", async () => {
    const cookie = await accountant();
    for (const [index, [status, to]] of (
      [
        ["DRAFT", "IN_REVIEW"],
        ["READY", "FUNDRAISING"],
        ["FUNDRAISING", "DISBURSING"],
        ["FUNDRAISING", "SUSPENDED"],
      ] as const
    ).entries()) {
      const round = await createFullRound({ number: index + 1, status });
      await expectRefused(round, bySchool(round.id, to, REASON, cookie), NOT_ALLOWED);
    }
  });
});

describe("DRAFT → IN_REVIEW", () => {
  it("succeeds with complete terms from today and verified bank details", async () => {
    const { id } = await createFullRound();

    const response = await bySchool(id, "IN_REVIEW").expect(200);

    expect(response.body).toMatchObject({ id, status: "IN_REVIEW", goalTetri: "100000" });
    expect(await stored(id)).toMatchObject({ status: "IN_REVIEW" });
  });

  it.each(["recipientId", "disburserId"])("needs a verified %s", async (path) => {
    const unverified = await createRecipient(test.prisma, { schoolId: school.id });
    const round = await createFullRound({ [path]: unverified.id });

    await expectRefused(
      round,
      bySchool(round.id, "IN_REVIEW"),
      conditionNotMet(path, "RECIPIENT_NOT_VERIFIED"),
    );
  });

  it.each<[keyof Round, Partial<Round>]>([
    ["goalTetri", { goalTetri: null }],
    ["taxNote", { taxNote: null }],
    ["recipientId", { recipientId: null }],
    ["carryoverDeadline", { carryoverDeadline: null }],
    ["minScholarshipNetTetri", { minScholarshipNetTetri: 100001n }],
  ])("needs a complete and correct %s", async (path, terms) => {
    const round = await createFullRound(terms);

    await expectRefused(
      round,
      bySchool(round.id, "IN_REVIEW"),
      conditionNotMet(path, "TERMS_INCOMPLETE"),
    );
  });

  it("names every empty term", async () => {
    const round = await createRound(test.prisma, { programId });

    const response = await bySchool(round.id, "IN_REVIEW").expect(409);

    expect((response.body as { errors: unknown[] }).errors).toHaveLength(14);
  });

  it("does not start in the past", async () => {
    const round = await createFullRound({ fundraisingStartsAt: firstMoment(-1) });

    await expectRefused(
      round,
      bySchool(round.id, "IN_REVIEW"),
      conditionNotMet("fundraisingStartsAt", "FUNDRAISING_STARTS_IN_PAST"),
    );
  });
});

describe("the operator's decision", () => {
  it("approves a round", async () => {
    const { id } = await createFullRound({ status: "IN_REVIEW" });

    const response = await byOperator(id, "READY").expect(200);

    expect(response.body).toMatchObject({ id, status: "READY" });
  });

  it.each(["IN_REVIEW", "READY"] as const)(
    "returns a round from %s with a note",
    async (status) => {
      const round = await createFullRound({ status });
      for (const reason of [undefined, "  "]) {
        await expectRefused(round, byOperator(round.id, "DRAFT", reason), {
          status: 400,
          code: "ROUND_TRANSITION_REASON_REQUIRED",
        });
      }

      await byOperator(round.id, "DRAFT", ` ${REASON} `).expect(200);

      expect(await stored(round.id)).toMatchObject({
        status: "DRAFT",
        reviewNote: REASON,
        statusReason: null,
      });
    },
  );

  it("does not take a status that does not exist or too long a reason", async () => {
    const round = await createFullRound({ status: "IN_REVIEW" });
    const problem = { status: 400, code: "VALIDATION_FAILED" };

    await expectRefused(round, byOperator(round.id, "OTHER" as RoundStatus), problem);
    await expectRefused(round, byOperator(round.id, "DRAFT", "a".repeat(1001)), problem);
  });
});

describe("fundraising", () => {
  it("starts from the first day", async () => {
    const early = await createFullRound({ status: "READY", fundraisingStartsAt: firstMoment(1) });
    const { id } = await createFullRound({ number: 2, status: "READY" });

    await expectRefused(
      early,
      bySchool(early.id, "FUNDRAISING"),
      conditionNotMet("fundraisingStartsAt", "FUNDRAISING_NOT_STARTED"),
    );
    await bySchool(id, "FUNDRAISING").expect(200);

    expect(await stored(id)).toMatchObject({ status: "FUNDRAISING" });
  });

  it("is closed early by the school, and its last day stays", async () => {
    const round = await createFullRound({ status: "FUNDRAISING" });

    await bySchool(round.id, "DISBURSING").expect(200);

    expect(await stored(round.id)).toEqual({ ...round, status: "DISBURSING" });
  });

  it("is closed by the system only after its last day, without an actor in the audit log", async () => {
    const rounds = test.app.get(RoundsService);
    const context = { actorId: null, action: "round.transition" } as const;
    const close = (id: string) =>
      rounds.transition(id, { to: "DISBURSING" }, { role: "SYSTEM" }, context);
    const running = await createFullRound({ status: "FUNDRAISING" });
    const ended = await createFullRound({
      number: 2,
      status: "FUNDRAISING",
      fundraisingEndsAt: lastMoment(-1),
    });

    await expect(close(running.id)).rejects.toMatchObject({
      status: 409,
      response: {
        code: "ROUND_TRANSITION_CONDITION_NOT_MET",
        errors: [{ path: "fundraisingEndsAt", code: "FUNDRAISING_NOT_ENDED" }],
      },
    });
    await close(ended.id);

    expect(await stored(running.id)).toEqual(running);
    expect(await stored(ended.id)).toMatchObject({ status: "DISBURSING" });
    expect(await auditOf(ended.id)).toMatchObject([{ actorId: null }]);
  });
});

describe("suspending", () => {
  it.each(["READY", "FUNDRAISING"] as const)(
    "from %s needs a reason, and the operator returns the round exactly there",
    async (status) => {
      const round = await createFullRound({ status });
      await expectRefused(round, bySchool(round.id, "SUSPENDED"), {
        status: 400,
        code: "ROUND_TRANSITION_REASON_REQUIRED",
      });

      const response = await bySchool(round.id, "SUSPENDED", REASON).expect(200);

      const suspension = {
        status: "SUSPENDED",
        statusBeforeSuspend: status,
        statusReason: REASON,
      };
      expect(response.body).toMatchObject(suspension);
      expect(await stored(round.id)).toEqual({ ...round, ...suspension });
      const other = status === "READY" ? "FUNDRAISING" : "READY";
      expect((await byOperator(round.id, other)).body).toMatchObject(NOT_ALLOWED);
      await byOperator(round.id, status).expect(200);
      expect(await stored(round.id)).toEqual(round);
    },
  );

  it("is not possible while the scholarship is paid out", async () => {
    const round = await createFullRound({ status: "DISBURSING" });

    await expectRefused(round, byOperator(round.id, "SUSPENDED", REASON), NOT_ALLOWED);
  });
});

describe("cancelling", () => {
  it.each(["DRAFT", "IN_REVIEW", "READY", "FUNDRAISING", "SUSPENDED"] as const)(
    "from %s needs a reason",
    async (status) => {
      const round = await createFullRound({
        status,
        ...(status === "SUSPENDED" && { statusBeforeSuspend: "READY", statusReason: "TEST-OLD" }),
      });
      await expectRefused(round, byOperator(round.id, "CANCELLED"), {
        status: 400,
        code: "ROUND_TRANSITION_REASON_REQUIRED",
      });

      await byOperator(round.id, "CANCELLED", REASON).expect(200);

      expect(await stored(round.id)).toMatchObject({
        status: "CANCELLED",
        statusReason: REASON,
        statusBeforeSuspend: null,
      });
    },
  );
});

it.each(["DISBURSING", "CANCELLED"] as const)("%s → CLOSED does not work yet", async (status) => {
  const round = await createFullRound({ status });
  const problem = { status: 409, code: "ROUND_TRANSITION_NOT_AVAILABLE" };

  await expectRefused(round, byOperator(round.id, "CLOSED"), problem);
  await expectRefused(round, bySchool(round.id, "CLOSED", undefined, await accountant()), problem);
});

describe("in a suspended school", () => {
  const suspendSchool = () =>
    test.prisma.school.update({ where: { id: school.id }, data: { status: "SUSPENDED" } });
  const problem = { status: 403, code: "SCHOOL_SUSPENDED" };

  it("no round moves towards new money", async () => {
    const draft = await createFullRound();
    const inReview = await createFullRound({ number: 2, status: "IN_REVIEW" });
    const ready = await createFullRound({ number: 3, status: "READY" });
    const suspended = await createFullRound({
      number: 4,
      status: "SUSPENDED",
      statusBeforeSuspend: "FUNDRAISING",
    });
    await suspendSchool();

    await expectRefused(draft, bySchool(draft.id, "IN_REVIEW"), problem);
    await expectRefused(inReview, byOperator(inReview.id, "READY"), problem);
    await expectRefused(ready, bySchool(ready.id, "FUNDRAISING"), problem);
    await expectRefused(suspended, byOperator(suspended.id, "FUNDRAISING"), problem);
  });

  it("begun rounds are still finished or stopped", async () => {
    const closing = await createFullRound({ status: "FUNDRAISING" });
    const stopping = await createFullRound({ number: 2, status: "FUNDRAISING" });
    const disbursing = await createFullRound({ number: 3, status: "DISBURSING" });
    await suspendSchool();

    await bySchool(closing.id, "DISBURSING").expect(200);
    await bySchool(stopping.id, "SUSPENDED", REASON).expect(200);
    // Not refused because of the school: closing itself comes later.
    await expectRefused(
      disbursing,
      bySchool(disbursing.id, "CLOSED", undefined, await accountant()),
      { status: 409, code: "ROUND_TRANSITION_NOT_AVAILABLE" },
    );
  });
});

describe("the audit log", () => {
  it("records who changed the status, without the reason", async () => {
    const { id } = await createFullRound({ status: "FUNDRAISING" });

    await bySchool(id, "SUSPENDED", REASON).expect(200);

    const entries = await auditOf(id);
    expect(entries).toMatchObject([
      {
        actorId: admin.id,
        action: "round.transition",
        entityType: "round",
        before: { status: "FUNDRAISING", statusBeforeSuspend: null },
        after: { status: "SUSPENDED", statusBeforeSuspend: "FUNDRAISING" },
      },
    ]);
    expect(JSON.stringify(entries)).not.toContain(REASON);
  });

  it("stops the transition, its event and its email when it cannot be written", async () => {
    const round = await createFullRound();
    await test.prisma.$executeRawUnsafe(
      `ALTER TABLE "audit_log" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
    );
    try {
      await bySchool(round.id, "IN_REVIEW").expect(500);
    } finally {
      await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" DROP CONSTRAINT "refuse_all"`);
    }
    expect(await stored(round.id)).toEqual(round);

    // Waiting for a later transition shows that the first had its chance to send something.
    await bySchool(round.id, "IN_REVIEW").expect(200);
    await vi.waitFor(() => expect(test.mail.sent).not.toHaveLength(0));
    expect(test.mail.sent).toHaveLength(1);
    expect(revalidate).toHaveBeenCalledTimes(1);
  });
});

it("lets only one of two simultaneous transitions through", async () => {
  const draft = await createFullRound();
  const running = await createFullRound({ number: 2, status: "FUNDRAISING" });

  const submitted = await Promise.all([
    bySchool(draft.id, "IN_REVIEW"),
    bySchool(draft.id, "IN_REVIEW"),
  ]);
  const stopped = await Promise.all([
    bySchool(running.id, "DISBURSING"),
    byOperator(running.id, "SUSPENDED", REASON),
  ]);

  for (const responses of [submitted, stopped]) {
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
  }
  expect(await auditOf(draft.id)).toHaveLength(1);
  expect(await auditOf(running.id)).toHaveLength(1);
});

describe("after the commit", () => {
  const mailTo = ({ email }: User) => test.mail.sent.filter(({ to }) => to === email);

  it("refreshes the pages of the round and of every address of the school", async () => {
    const oldSlug = `${school.slug}-old`;
    await test.prisma.schoolSlug.create({ data: { slug: oldSlug, schoolId: school.id } });
    const { id } = await createFullRound({ status: "READY" });

    await bySchool(id, "FUNDRAISING").expect(200);

    await vi.waitFor(() => expect(revalidate).toHaveBeenCalledTimes(1));
    const [tags] = revalidate.mock.calls[0] ?? [];
    expect(tags?.toSorted()).toEqual(
      [`round:${id}`, `school:${school.slug}`, `school:${oldSlug}`].sort(),
    );
    expect(test.mail.sent).toEqual([]);
  });

  it("tells the operator about a submitted round", async () => {
    const { id } = await createFullRound();

    await bySchool(id, "IN_REVIEW").expect(200);

    await vi.waitFor(() => expect(mailTo(operator)).toHaveLength(1));
    const [mail] = mailTo(operator);
    expect(mail?.subject).toBe("რაუნდი შემოწმებას ელოდება");
    expect(mail?.html).toContain(school.name);
    expect(mail?.html).toContain('href="http://localhost:3000/operator/rounds"');
    expect(mailTo(admin)).toEqual([]);
  });

  it("tells every admin of the school, and nobody else, about the decision", async () => {
    const secondAdmin = await createUser(test.prisma);
    const bookkeeper = await createUser(test.prisma);
    await joinAs(secondAdmin, "SCHOOL_ADMIN");
    await joinAs(bookkeeper, "SCHOOL_ACCOUNTANT");
    const { id } = await createFullRound({ status: "IN_REVIEW" });

    await byOperator(id, "READY").expect(200);
    await vi.waitFor(() => expect(test.mail.sent).toHaveLength(2));
    await byOperator(id, "DRAFT", "TEST-FIRST\nTEST-SECOND").expect(200);
    await vi.waitFor(() => expect(test.mail.sent).toHaveLength(4));

    for (const user of [admin, secondAdmin]) {
      const [approved, rejected] = mailTo(user);
      expect(approved?.subject).toBe("რაუნდი დამტკიცებულია");
      expect(rejected?.subject).toBe("რაუნდი შესასწორებლად დაბრუნდა");
      expect(rejected?.html).toMatch(/TEST-FIRST<br\s*\/?>TEST-SECOND/);
      for (const mail of [approved, rejected]) {
        expect(mail?.html).toContain(school.name);
        expect(mail?.html).toContain(`href="http://localhost:3000/school/rounds/${id}"`);
      }
    }
  });

  it("does not call a resumed round approved", async () => {
    const { id } = await createFullRound({ status: "SUSPENDED", statusBeforeSuspend: "READY" });
    await byOperator(id, "READY").expect(200);
    await vi.waitFor(() => expect(revalidate).toHaveBeenCalledTimes(1));

    await byOperator(id, "DRAFT", REASON).expect(200);

    await vi.waitFor(() => expect(test.mail.sent).not.toHaveLength(0));
    expect(test.mail.sent.map(({ subject }) => subject)).toEqual(["რაუნდი შესასწორებლად დაბრუნდა"]);
  });
});
