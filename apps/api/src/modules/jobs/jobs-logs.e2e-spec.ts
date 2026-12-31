import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, TEST_JOB_SECRET, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { loggerOptions } from "../../common/logging/logger-options";
import { RoundsService } from "../rounds/rounds.service";

const WRONG_SECRET = "TEST-WRONG-MARKER";
const HOUR_MS = 60 * 60 * 1_000;
const DONOR = { donorEmail: "logged-donor@example.com", publicName: "TEST-NAME-MARKER" };

// Returns every finished line as it goes to the output. The first app of the process creates the
// one root logger, so this spy has to exist before it.
const streamWrite = vi.spyOn(
  loggerOptions.hooks as { streamWrite: (line: string) => string },
  "streamWrite",
);

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp();
  test.app.useLogger(test.app.get(PinoLogger));
});

afterAll(() => test.app.close());

const tick = (secret = TEST_JOB_SECRET) =>
  request(test.app.getHttpServer()).post("/api/v1/internal/jobs/tick").set("X-Job-Secret", secret);
const logged = () => streamWrite.mock.results.map(({ value }) => String(value)).join("");

it("logs ticks and their failures without the secret", async () => {
  await tick(WRONG_SECRET).expect(401);
  vi.spyOn(test.app.get(RoundsService), "listDue").mockRejectedValueOnce(new Error("TEST-CAUSE"));
  await tick().expect(500);
  await tick().expect(200);

  const output = logged();
  expect(output).toContain('"path":"/api/v1/internal/jobs/tick"');
  expect(output).toContain('"step":"roundsStarted"');
  expect(output).toContain("TEST-CAUSE");
  for (const secret of [TEST_JOB_SECRET, WRONG_SECRET]) expect(output).not.toContain(secret);
});

it("logs reminders, expiries and their failures without the donor and the account", async () => {
  const { id: schoolId } = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, { schoolId });
  const { id: recipientId, iban } = await createRecipient(test.prisma, {
    schoolId,
    verifiedAt: new Date(),
  });
  const { id: roundId } = await createRound(test.prisma, {
    programId,
    recipientId,
    status: "FUNDRAISING",
    fundraisingEndsAt: new Date(Date.now() + 48 * HOUR_MS),
  });
  const addPledge = (hoursLeft: number) =>
    createPledge(test.prisma, {
      ...DONOR,
      roundId,
      expiresAt: new Date(Date.now() + hoursLeft * HOUR_MS),
    });
  const reminded = await addPledge(1);
  const expired = await addPledge(-1);

  // Postgres quotes the whole refused row in its error.
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "pledge" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
  );
  const failed = await tick().expect(500);
  await test.prisma.$executeRawUnsafe(`ALTER TABLE "pledge" DROP CONSTRAINT "refuse_all"`);
  expect(failed.body).toMatchObject({ errors: 2 });
  test.mail.failure = new Error(`Refused: ${DONOR.donorEmail} ${iban}`);
  await tick().expect(200);
  await vi.waitFor(() => expect(logged()).toContain("Email was not sent"));
  test.mail.failure = undefined;
  const later = await addPledge(1);
  await tick().expect(200);
  await vi.waitFor(() => expect(logged()).toContain("Email sent"));

  const output = logged();
  expect(output).toContain('"step":"remindersSent"');
  expect(output).toContain('"step":"pledgesExpired"');
  const tokens = [reminded, expired, later].map(({ statusToken }) => statusToken);
  for (const value of [...Object.values(DONOR), iban, ...tokens]) {
    expect(output).not.toContain(value);
  }
});
