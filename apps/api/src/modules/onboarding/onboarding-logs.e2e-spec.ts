import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createApplication } from "../../../test/factories/application.factory";
import { createFile } from "../../../test/factories/file.factory";
import { createMunicipality } from "../../../test/factories/municipality.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";
import { sessionCookie } from "../../../test/session-cookie";
import { loggerOptions } from "../../common/logging/logger-options";

const OPERATOR = "logged-operator@example.com";
const CONTACT = {
  contactName: "TEST-CONTACT-MARKER",
  contactEmail: "logged-contact@example.com",
  contactPhone: "+995 000 11 22 33",
};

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

beforeEach(() => {
  streamWrite.mockClear();
});

afterAll(() => test.app.close());

const logged = () => streamWrite.mock.results.map(({ value }) => String(value)).join("");

it("logs applications and their failures without the contact details", async () => {
  await createUser(test.prisma, { email: OPERATOR, platformRole: "OPERATOR" });
  const application = {
    schoolName: "სატესტო სკოლა",
    registryCode: "000000000",
    municipalityId: (await createMunicipality(test.prisma)).id,
    ...CONTACT,
    authorizationLetterFileId: (await createFile(test.prisma)).id,
  };
  const submit = (body: object) =>
    request(test.app.getHttpServer())
      .post("/api/v1/school-applications")
      .set("X-Turnstile-Token", FakeTurnstileService.VALID_TOKEN)
      .send(body);

  await submit({ ...application, registryCode: "invalid" }).expect(400);
  // Postgres quotes the whole refused row in its error.
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "school_application" ADD CONSTRAINT "refuse_all" CHECK (false)`,
  );
  await submit(application).expect(500);
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "school_application" DROP CONSTRAINT "refuse_all"`,
  );
  await submit(application).expect(201);
  await vi.waitFor(() => expect(logged()).toContain("Email sent"));
  await submit(application).expect(422);

  const output = logged();
  expect(output).toContain('"path":"/api/v1/school-applications"');
  expect(output).toContain('"context":"AllExceptionsFilter"');
  for (const value of [...Object.values(CONTACT), OPERATOR]) expect(output).not.toContain(value);
});

it("logs suggestions and their failures without the email and the message", async () => {
  const suggestion = {
    schoolName: "სატესტო სკოლა",
    message: "TEST-MESSAGE-MARKER",
    suggesterEmail: "logged-guest@example.com",
  };
  const submit = (body: object) =>
    request(test.app.getHttpServer())
      .post("/api/v1/school-suggestions")
      .set("X-Turnstile-Token", FakeTurnstileService.VALID_TOKEN)
      .send(body);

  await submit({ ...suggestion, schoolName: "" }).expect(400);
  // Postgres quotes the whole refused row in its error.
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "school_suggestion" ADD CONSTRAINT "refuse_all" CHECK (false)`,
  );
  await submit(suggestion).expect(500);
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "school_suggestion" DROP CONSTRAINT "refuse_all"`,
  );
  await submit(suggestion).expect(204);

  const output = logged();
  expect(output).toContain('"path":"/api/v1/school-suggestions"');
  expect(output).toContain('"context":"AllExceptionsFilter"');
  for (const value of [suggestion.message, suggestion.suggesterEmail]) {
    expect(output).not.toContain(value);
  }
});

it("logs reviews and their failures without the contact, the note, the letter and the token", async () => {
  const reviewNote = "TEST-NOTE-MARKER";
  const { id: userId } = await createUser(test.prisma, {
    platformRole: "OPERATOR",
    twoFactorEnabled: true,
  });
  const session = await createSession(test.prisma, { userId, twoFactorVerified: true });
  const cookie = await sessionCookie(session);
  const server = test.app.getHttpServer();
  const post = (path: string, body = {}) =>
    request(server).post(`/api/v1/operator/applications/${path}`).set({ cookie }).send(body);
  const approved = await createApplication(test.prisma, CONTACT);
  const rejected = await createApplication(test.prisma, CONTACT);

  const detail = await request(server)
    .get(`/api/v1/operator/applications/${approved.id}`)
    .set({ cookie })
    .expect(200);
  const { search } = new URL((detail.body as { letterUrl: string }).letterUrl);
  // Postgres quotes the whole refused row in its error.
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "invitation" ADD CONSTRAINT "refuse_all" CHECK (false)`,
  );
  await post(`${approved.id}/approve`).expect(500);
  await test.prisma.$executeRawUnsafe(`ALTER TABLE "invitation" DROP CONSTRAINT "refuse_all"`);
  await post(`${approved.id}/approve`).expect(200);
  await post(`${rejected.id}/reject`, { reviewNote }).expect(200);
  await vi.waitFor(() => expect(logged().match(/Email sent/g)).toHaveLength(3));

  const output = logged();
  expect(output).toContain('"context":"AllExceptionsFilter"');
  const { id: token } = await test.prisma.invitation.findFirstOrThrow();
  for (const value of [...Object.values(CONTACT), reviewNote, search, token]) {
    expect(output).not.toContain(value);
  }
});
