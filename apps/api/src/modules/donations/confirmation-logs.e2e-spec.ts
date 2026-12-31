import { randomUUID } from "node:crypto";
import { lastDayCodec } from "@fesvebi/shared/day";
import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { loggerOptions } from "../../common/logging/logger-options";

const DONOR_EMAIL = "logged-donor@example.com";
const TRANSFER = {
  receivedTetri: "5000",
  bankDate: "2026-10-25",
  bankTransactionRef: "TEST-TX-MARKER",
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

it("logs confirmations and their failures without the donor and the bank transaction", async () => {
  const { id: schoolId, organizationId } = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, { schoolId });
  const { id: recipientId } = await createRecipient(test.prisma, { schoolId });
  const { id: roundId } = await createRound(test.prisma, {
    programId,
    recipientId,
    status: "FUNDRAISING",
    fundraisingEndsAt: lastDayCodec.decode("2026-11-15"),
  });
  const { id: userId } = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId, role: "SCHOOL_ACCOUNTANT" });
  const cookie = await sessionCookie(
    await createSession(test.prisma, { userId, activeOrganizationId: organizationId }),
  );
  const confirm = async (transfer: object = TRANSFER) => {
    const { id } = await createPledge(test.prisma, { roundId, donorEmail: DONOR_EMAIL });
    return request(test.app.getHttpServer())
      .post(`/api/v1/school/pledges/${id}/confirm`)
      .set({ cookie })
      .set("Idempotency-Key", randomUUID())
      .send(transfer);
  };
  const statuses: number[] = [];

  statuses.push((await confirm({ ...TRANSFER, receivedTetri: "0" })).status);
  // Postgres quotes the whole refused row in its error.
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "bank_confirmation" ADD CONSTRAINT "refuse_all" CHECK (false)`,
  );
  statuses.push((await confirm()).status);
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "bank_confirmation" DROP CONSTRAINT "refuse_all"`,
  );
  statuses.push((await confirm()).status);
  // The same transfer again: the error of the unique index names it.
  statuses.push((await confirm()).status);

  expect(statuses).toEqual([400, 500, 200, 409]);
  await vi.waitFor(() => expect(logged()).toContain("Email sent"));
  const output = logged();
  expect(output).toContain('"context":"AllExceptionsFilter"');
  for (const value of [DONOR_EMAIL, TRANSFER.bankTransactionRef]) {
    expect(output).not.toContain(value);
  }
});
