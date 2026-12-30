import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { loggerOptions } from "../../common/logging/logger-options";

const TERMS = {
  selectionCriteria: "TEST-CRITERIA",
  eligibleGroup: "TEST-GROUP",
  allocationRule: "TEST-ALLOCATION",
  taxNote: "TEST-TAX",
  refundPolicy: "TEST-REFUND",
  feePolicy: "TEST-FEE",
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

it("logs what Postgres refuses without the terms, the reason and the note", async () => {
  const { id: schoolId, organizationId } = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, { schoolId });
  const round = await createRound(test.prisma, { programId, status: "READY", ...TERMS });
  const admin = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId: admin.id, role: "SCHOOL_ADMIN" });
  const adminCookie = await sessionCookie(
    await createSession(test.prisma, { userId: admin.id, activeOrganizationId: organizationId }),
  );
  const operator = await createUser(test.prisma, {
    platformRole: "OPERATOR",
    twoFactorEnabled: true,
  });
  const operatorCookie = await sessionCookie(
    await createSession(test.prisma, { userId: operator.id, twoFactorVerified: true }),
  );
  const post = (path: string, cookie: string, body: object) =>
    request(test.app.getHttpServer()).post(`/api/v1/${path}`).set({ cookie }).send(body);
  const transitions = `operator/rounds/${round.id}/transitions`;

  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "round" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
  );
  await post("school/rounds", adminCookie, TERMS).expect(500);
  await post(transitions, operatorCookie, { to: "SUSPENDED", reason: "TEST-REASON" }).expect(500);
  await post(transitions, operatorCookie, { to: "DRAFT", reason: "TEST-NOTE" }).expect(500);

  await vi.waitFor(() => expect(logged().split("refuse_all").length).toBeGreaterThan(3));
  for (const path of ["school/rounds", transitions]) {
    await vi.waitFor(() => expect(logged()).toContain(`"path":"/api/v1/${path}"`));
  }
  expect(logged()).not.toContain("TEST-");
});
