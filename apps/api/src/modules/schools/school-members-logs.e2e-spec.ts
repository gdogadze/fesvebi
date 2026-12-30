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

const ADMIN = "logged-admin@example.com";
const INVITED = "logged-invited@example.com";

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

it("logs members, invitations and their failures without the addresses and the token", async () => {
  const { organizationId } = await createSchool(test.prisma);
  const { id: userId } = await createUser(test.prisma, { email: ADMIN });
  const role = "SCHOOL_ADMIN";
  await createMember(test.prisma, { organizationId, userId, role });
  const session = { userId, activeOrganizationId: organizationId };
  const cookie = await sessionCookie(await createSession(test.prisma, session));
  const server = test.app.getHttpServer();
  const invite = (email: string) =>
    request(server).post("/api/v1/school/invitations").set({ cookie }).send({ email, role });

  await request(server).get("/api/v1/school/members").set({ cookie }).expect(200);
  await invite(ADMIN).expect(409);
  // Postgres quotes the whole refused row in its error.
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "invitation" ADD CONSTRAINT "refuse_all" CHECK (false)`,
  );
  await invite(INVITED).expect(500);
  await test.prisma.$executeRawUnsafe(`ALTER TABLE "invitation" DROP CONSTRAINT "refuse_all"`);
  await invite(INVITED).expect(201);
  await vi.waitFor(() => expect(logged()).toContain("Email sent"));
  const { id: token } = await test.prisma.invitation.findFirstOrThrow();
  await request(server).delete(`/api/v1/school/invitations/${token}`).set({ cookie }).expect(204);

  await vi.waitFor(() => expect(logged()).toContain('"path":"/api/v1/school/invitations/[RED'));
  const output = logged();
  expect(output).toContain('"context":"AllExceptionsFilter"');
  for (const value of [ADMIN, INVITED, token]) expect(output).not.toContain(value);
});
