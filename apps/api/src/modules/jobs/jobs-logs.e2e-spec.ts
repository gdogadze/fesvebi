import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, TEST_JOB_SECRET, type TestApp } from "../../../test/create-test-app";
import { loggerOptions } from "../../common/logging/logger-options";
import { RoundsService } from "../rounds/rounds.service";

const WRONG_SECRET = "TEST-WRONG-MARKER";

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

it("logs ticks and their failures without the secret", async () => {
  const tick = (secret: string) =>
    request(test.app.getHttpServer())
      .post("/api/v1/internal/jobs/tick")
      .set("X-Job-Secret", secret);

  await tick(WRONG_SECRET).expect(401);
  vi.spyOn(test.app.get(RoundsService), "listDue").mockRejectedValueOnce(new Error("TEST-CAUSE"));
  await tick(TEST_JOB_SECRET).expect(500);
  await tick(TEST_JOB_SECRET).expect(200);

  const output = streamWrite.mock.results.map(({ value }) => String(value)).join("");
  expect(output).toContain('"path":"/api/v1/internal/jobs/tick"');
  expect(output).toContain('"step":"roundsStarted"');
  expect(output).toContain("TEST-CAUSE");
  for (const secret of [TEST_JOB_SECRET, WRONG_SECRET]) expect(output).not.toContain(secret);
});
