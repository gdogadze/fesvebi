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

const MEMBER = "logged-member@example.com";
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

it("logs what the operator does without the addresses and the token", async () => {
  const { id: schoolId, organizationId } = await createSchool(test.prisma);
  const { id: memberId } = await createUser(test.prisma, { email: MEMBER });
  await createMember(test.prisma, { organizationId, userId: memberId, role: "SCHOOL_ADMIN" });
  const { id: userId } = await createUser(test.prisma, {
    platformRole: "OPERATOR",
    twoFactorEnabled: true,
  });
  const session = await createSession(test.prisma, { userId, twoFactorVerified: true });
  const cookie = await sessionCookie(session);
  const server = test.app.getHttpServer();
  const path = `/api/v1/operator/schools/${schoolId}`;
  const invite = (email: string) =>
    request(server).post(`${path}/invitations`).set({ cookie }).send({ email });

  await request(server).get(path).set({ cookie }).expect(200);
  await invite(MEMBER).expect(409);
  await invite(INVITED).expect(201);
  await vi.waitFor(() => expect(logged()).toContain("Email sent"));
  const { id: token } = await test.prisma.invitation.findFirstOrThrow();
  await request(server).delete(`${path}/invitations/${token}`).set({ cookie }).expect(204);

  await vi.waitFor(() => expect(logged()).toContain(`"path":"${path}/invitations/[RED`));
  for (const value of [MEMBER, INVITED, token]) expect(logged()).not.toContain(value);
});
