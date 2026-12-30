import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { loggerOptions } from "../../common/logging/logger-options";

// Made up: no bank has the code XX.
const IBAN = "GE57XX0000000000001234";
const DETAILS = {
  type: "SCHOOL",
  legalName: "TEST-LEGAL-NAME",
  identificationCode: "000000000",
  accountHolder: "TEST-HOLDER",
  iban: IBAN,
  bankName: "TEST-BANK",
  paymentPurposeTemplate: "{code}",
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

afterAll(() => test.app.close());

const logged = () => streamWrite.mock.results.map(({ value }) => String(value)).join("");

it("logs what happens to bank details without the account, also when Postgres refuses it", async () => {
  const { organizationId } = await createSchool(test.prisma);
  const { id: userId } = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId, role: "SCHOOL_ADMIN" });
  const session = await createSession(test.prisma, {
    userId,
    activeOrganizationId: organizationId,
  });
  const cookie = await sessionCookie(session);
  const path = "/api/v1/school/recipients";
  const post = (body: object) =>
    request(test.app.getHttpServer()).post(path).set({ cookie }).send(body);

  await post(DETAILS).expect(201);
  await post({ ...DETAILS, iban: IBAN.replace("GE57", "GE58") }).expect(400);
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "recipient_entity" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
  );
  await post({ ...DETAILS, iban: "GE57 XX00 0000 0000 0012 34" }).expect(500);

  await vi.waitFor(() => expect(logged()).toContain("refuse_all"));
  await vi.waitFor(() => expect(logged().split(`"path":"${path}"`).length).toBeGreaterThan(3));
  for (const value of ["XX00", "0000001234", "TEST-"]) expect(logged()).not.toContain(value);
});
