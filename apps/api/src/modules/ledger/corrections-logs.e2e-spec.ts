import { randomUUID } from "node:crypto";
import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { loggerOptions } from "../../common/logging/logger-options";
import { LedgerService } from "./ledger.service";

const CORRECTION = { amountTetri: "-450", correctedTetri: "5000", reason: "TEST-REASON MARKER" };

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

it("logs corrections and their failures without the reason", async () => {
  const { id: schoolId } = await createSchool(test.prisma);
  const { id: programId } = await createProgram(test.prisma, { schoolId });
  const { id: recipientId } = await createRecipient(test.prisma, { schoolId });
  const { id: roundId } = await createRound(test.prisma, {
    programId,
    recipientId,
    status: "FUNDRAISING",
    fundraisingEndsAt: lastDayCodec.decode("2026-11-15"),
  });
  const { id: pledgeId } = await createPledge(test.prisma, { roundId });
  const { id: actorId } = await createUser(test.prisma, {
    platformRole: "OPERATOR",
    twoFactorEnabled: true,
  });
  const cookie = await sessionCookie(
    await createSession(test.prisma, { userId: actorId, twoFactorVerified: true }),
  );
  const { id: entryId } = await test.app.get(LedgerService).confirmDonation(
    { roundId, idempotencyKey: randomUUID(), context: { actorId, action: "donation.confirm" } },
    {
      pledgeId,
      receivedTetri: 5000n,
      bankDate: firstDayCodec.decode("2026-10-25"),
      bankTransactionRef: "TEST-TX",
    },
  );
  const path = `/api/v1/operator/ledger/${entryId}/corrections`;
  const correct = async (body: object = CORRECTION) => {
    const response = await request(test.app.getHttpServer())
      .post(path)
      .set({ cookie })
      .set("Idempotency-Key", randomUUID())
      .send(body);
    return response.status;
  };
  const statuses: number[] = [];

  statuses.push(await correct({ ...CORRECTION, amountTetri: "0" }));
  // Postgres quotes the whole refused row in its error.
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "ledger_entry" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
  );
  statuses.push(await correct());
  await test.prisma.$executeRawUnsafe(`ALTER TABLE "ledger_entry" DROP CONSTRAINT "refuse_all"`);
  statuses.push(await correct());
  statuses.push(await correct());

  expect(statuses).toEqual([400, 500, 201, 409]);
  await vi.waitFor(() => expect(logged().split(`"path":"${path}"`)).toHaveLength(5));
  expect(logged()).toContain("refuse_all");
  expect(logged()).not.toContain("MARKER");
});
