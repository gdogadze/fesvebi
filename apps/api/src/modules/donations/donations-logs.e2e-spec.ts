import { randomUUID } from "node:crypto";
import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";
import { loggerOptions } from "../../common/logging/logger-options";

const DAY_MS = 24 * 60 * 60 * 1_000;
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

const logged = () => streamWrite.mock.results.map(({ value }) => String(value)).join("");

it("logs pledges and their failures without the donor, the token and the account", async () => {
  const { id: schoolId } = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, { schoolId });
  const { id: recipientId, iban } = await createRecipient(test.prisma, {
    schoolId,
    verifiedAt: new Date(),
  });
  const { id } = await createRound(test.prisma, {
    programId,
    recipientId,
    status: "FUNDRAISING",
    fundraisingStartsAt: new Date(Date.now() - DAY_MS),
    fundraisingEndsAt: new Date(Date.now() + DAY_MS),
  });
  const submit = (body: object) =>
    request(test.app.getHttpServer())
      .post(`/api/v1/rounds/${id}/pledges`)
      .set("X-Turnstile-Token", FakeTurnstileService.VALID_TOKEN)
      .set("Idempotency-Key", randomUUID())
      .send(body);
  const pledge = { ...DONOR, amountTetri: "5000" };

  await submit({ ...pledge, amountTetri: "0" }).expect(400);
  // Postgres quotes the whole refused row in its error.
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "pledge" ADD CONSTRAINT "refuse_all" CHECK (false)`,
  );
  await submit(pledge).expect(500);
  await test.prisma.$executeRawUnsafe(`ALTER TABLE "pledge" DROP CONSTRAINT "refuse_all"`);
  test.mail.failure = new Error(`Refused: ${DONOR.donorEmail} ${iban}`);
  await submit(pledge).expect(201);
  await vi.waitFor(() => expect(logged()).toContain("Email was not sent"));
  test.mail.failure = undefined;
  const response = await submit(pledge).expect(201);
  await vi.waitFor(() => expect(logged()).toContain("Email sent"));

  const { statusUrl } = response.body as { statusUrl: string };
  const { pathname, searchParams } = new URL(statusUrl);
  const token = searchParams.get("t") ?? "";
  const openStatus = () =>
    request(test.app.getHttpServer()).get(`/api/v1${pathname}`).query({ t: token });
  await openStatus().expect(200);
  await test.prisma.$executeRawUnsafe(`ALTER TABLE "pledge" RENAME TO "pledge_away"`);
  await openStatus().expect(500);
  await test.prisma.$executeRawUnsafe(`ALTER TABLE "pledge_away" RENAME TO "pledge"`);
  const { statusToken } = await test.prisma.pledge.findFirstOrThrow({
    orderBy: { createdAt: "desc" },
  });
  const output = logged();
  expect(output).toContain(`"path":"/api/v1/rounds/${id}/pledges"`);
  expect(output).toContain(`"path":"/api/v1${pathname}"`);
  expect(output).toContain('"context":"AllExceptionsFilter"');
  expect(token).not.toBe("");
  for (const value of [...Object.values(DONOR), token, statusToken, iban]) {
    expect(output).not.toContain(value);
  }
});
