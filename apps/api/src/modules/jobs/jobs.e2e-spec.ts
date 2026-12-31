import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";
import { createTestApp, TEST_JOB_SECRET, type TestApp } from "../../../test/create-test-app";
import { createProgram } from "../../../test/factories/program.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { Clock } from "../../common/clock";
import { RevalidationService } from "../../common/revalidation/revalidation.service";
import type { Round, School } from "../../generated/prisma/client";
import { RoundsService } from "../rounds/rounds.service";

const STARTS_AT = new Date("2030-01-10T00:00:00+04:00");
const ENDS_AT = new Date("2030-02-10T23:59:59.999+04:00");
const justBefore = (moment: Date) => new Date(moment.getTime() - 1);

let test: TestApp;
let now: MockInstance<Clock["now"]>;
let revalidate: MockInstance<RevalidationService["revalidate"]>;
let school: School;
let programId: string;

beforeAll(async () => {
  test = await createTestApp();
  now = vi.spyOn(test.app.get(Clock, { strict: false }), "now");
  revalidate = vi.spyOn(test.app.get(RevalidationService), "revalidate").mockResolvedValue();
});

beforeEach(async () => {
  school = await createSchool(test.prisma);
  programId = (await createProgram(test.prisma, { schoolId: school.id })).id;
  now.mockReturnValue(STARTS_AT);
  revalidate.mockClear();
});

// A tick moves the rounds of every school, so each test starts without any.
afterEach(() => test.prisma.round.deleteMany());

afterAll(() => test.app.close());

const post = () => request(test.app.getHttpServer()).post("/api/v1/internal/jobs/tick");
const tick = () => post().set("X-Job-Secret", TEST_JOB_SECRET);
const done = (roundsStarted: number, roundsEnded: number, errors = 0) => ({
  steps: { roundsStarted, roundsEnded, remindersSent: 0, pledgesExpired: 0 },
  errors,
});

const addRound = (overrides: Partial<Round> = {}) =>
  createRound(test.prisma, {
    programId,
    status: "READY",
    fundraisingStartsAt: STARTS_AT,
    fundraisingEndsAt: ENDS_AT,
    ...overrides,
  });
const stored = (id: string) => test.prisma.round.findUniqueOrThrow({ where: { id } });
const auditOf = (id: string) => test.prisma.auditLog.findMany({ where: { entityId: id } });

/** The audit log refuses the round, so its transition fails. */
async function whileRefusing({ id }: Round, work: () => Promise<void>) {
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "audit_log" ADD CONSTRAINT "refuse_one" CHECK ("entityId" <> '${id}')`,
  );
  try {
    await work();
  } finally {
    await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" DROP CONSTRAINT "refuse_one"`);
  }
}

describe("access", () => {
  it.each([
    ["no secret", undefined],
    ["an empty secret", ""],
    ["a wrong secret", TEST_JOB_SECRET.replace("test", "TEST")],
    ["a part of the secret", TEST_JOB_SECRET.slice(0, -1)],
  ])("is refused with %s", async (_name, secret) => {
    const round = await addRound();

    const response = await (secret === undefined ? post() : post().set("X-Job-Secret", secret));

    expect(response.body).toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(await stored(round.id)).toEqual(round);
  });
});

describe("a tick", () => {
  it("starts a round from the first moment of its first day", async () => {
    const round = await addRound();
    now.mockReturnValue(justBefore(STARTS_AT));
    expect((await tick().expect(200)).body).toEqual(done(0, 0));
    expect(await stored(round.id)).toEqual(round);

    now.mockReturnValue(STARTS_AT);
    expect((await tick().expect(200)).body).toEqual(done(1, 0));

    expect(await stored(round.id)).toEqual({ ...round, status: "FUNDRAISING" });
  });

  it("ends a round from the last moment of its last day", async () => {
    const round = await addRound({ status: "FUNDRAISING" });
    now.mockReturnValue(justBefore(ENDS_AT));
    expect((await tick().expect(200)).body).toEqual(done(0, 0));
    expect(await stored(round.id)).toEqual(round);

    now.mockReturnValue(ENDS_AT);
    expect((await tick().expect(200)).body).toEqual(done(0, 1));

    expect(await stored(round.id)).toEqual({ ...round, status: "DISBURSING" });
  });

  it("has the same effects as a transition by a user, without an actor", async () => {
    const { id } = await addRound();

    await tick().expect(200);

    expect(await auditOf(id)).toMatchObject([
      {
        actorId: null,
        action: "round.transition",
        entityType: "round",
        before: { status: "READY" },
        after: { status: "FUNDRAISING" },
      },
    ]);
    await vi.waitFor(() => expect(revalidate).toHaveBeenCalledTimes(1));
    expect(revalidate.mock.calls[0]?.[0]).toContain(`round:${id}`);
  });

  it("moves a round through both dates when both have passed", async () => {
    const { id } = await addRound();
    now.mockReturnValue(ENDS_AT);

    expect((await tick().expect(200)).body).toEqual(done(1, 1));

    expect(await stored(id)).toMatchObject({ status: "DISBURSING" });
  });

  it("does not touch rounds in other statuses", async () => {
    const rounds = await Promise.all(
      (["DRAFT", "IN_REVIEW", "SUSPENDED", "DISBURSING", "CANCELLED"] as const).map(
        (status, index) =>
          addRound({
            number: index + 1,
            status,
            statusBeforeSuspend: status === "SUSPENDED" ? "FUNDRAISING" : null,
          }),
      ),
    );
    now.mockReturnValue(ENDS_AT);

    expect((await tick().expect(200)).body).toEqual(done(0, 0));

    for (const round of rounds) expect(await stored(round.id)).toEqual(round);
  });

  it("starts no round of a suspended school until it is active again, but ends its rounds", async () => {
    const ready = await addRound({ fundraisingEndsAt: new Date("2030-03-10T23:59:59.999+04:00") });
    const running = await addRound({ number: 2, status: "FUNDRAISING" });
    const setStatus = (status: School["status"]) =>
      test.prisma.school.update({ where: { id: school.id }, data: { status } });
    now.mockReturnValue(ENDS_AT);

    await setStatus("SUSPENDED");
    expect((await tick().expect(200)).body).toEqual(done(0, 1));
    expect(await stored(ready.id)).toEqual(ready);
    expect(await stored(running.id)).toMatchObject({ status: "DISBURSING" });

    await setStatus("ACTIVE");
    expect((await tick().expect(200)).body).toEqual(done(1, 0));
  });
});

describe("a repeated tick", () => {
  it("finds nothing more to do", async () => {
    const { id } = await addRound();

    await tick().expect(200);
    expect((await tick().expect(200)).body).toEqual(done(0, 0));

    expect(await auditOf(id)).toHaveLength(1);
  });

  it("at the same moment moves a round once, and neither fails", async () => {
    const { id } = await addRound();
    // Both list the round before either of them moves it.
    const rounds = test.app.get(RoundsService);
    const listDue = rounds.listDue.bind(rounds);
    let waiting = 0;
    const spy = vi.spyOn(rounds, "listDue").mockImplementation(async (to) => {
      const ids = await listDue(to);
      if (to === "FUNDRAISING") {
        waiting += 1;
        await vi.waitUntil(() => waiting === 2);
      }
      return ids;
    });

    const responses = await Promise.all([tick(), tick()]).finally(() => spy.mockRestore());

    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    const started = responses.map(({ body }) => (body as ReturnType<typeof done>).steps);
    expect(started.map(({ roundsStarted }) => roundsStarted).sort()).toEqual([0, 1]);
    expect(await auditOf(id)).toHaveLength(1);
  });
});

describe("a failure", () => {
  it("of one round answers 500, but does not stop the others", async () => {
    const failing = await addRound();
    const starting = await addRound({ number: 2 });
    const ending = await addRound({
      number: 3,
      status: "FUNDRAISING",
      fundraisingEndsAt: STARTS_AT,
    });

    await whileRefusing(failing, async () => {
      expect((await tick().expect(500)).body).toEqual(done(1, 1, 1));
    });

    expect(await stored(failing.id)).toEqual(failing);
    expect(await stored(starting.id)).toMatchObject({ status: "FUNDRAISING" });
    expect(await stored(ending.id)).toMatchObject({ status: "DISBURSING" });
    expect((await tick().expect(200)).body).toEqual(done(1, 0));
  });

  it("of one step answers 500, but does not stop the next", async () => {
    await addRound({ status: "FUNDRAISING", fundraisingEndsAt: STARTS_AT });
    vi.spyOn(test.app.get(RoundsService), "listDue").mockRejectedValueOnce(new Error("TEST"));

    expect((await tick().expect(500)).body).toEqual(done(0, 1, 1));
  });
});
