import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { cookieHeader, lastMagicLink } from "../../../test/sign-in";
import { loggerOptions } from "../../common/logging/logger-options";

const EMAIL = "logged@example.com";

// Returns every finished line as it goes to the output. The first app of the process creates the
// one root logger, so this spy has to exist before it.
const streamWrite = vi.spyOn(
  loggerOptions.hooks as { streamWrite: (line: string) => string },
  "streamWrite",
);
const consoleError = vi.spyOn(console, "error");

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp();
  test.app.useLogger(test.app.get(PinoLogger));
});

afterAll(() => test.app.close());

/** Runs `work` while Better Auth's queries on `table`, which read every column, fail. */
async function withoutColumn(
  table: "session" | "verification",
  column: "userAgent" | "value",
  work: () => Promise<unknown>,
) {
  await test.prisma.$executeRawUnsafe(
    `ALTER TABLE "${table}" RENAME COLUMN "${column}" TO "moved"`,
  );
  try {
    await work();
  } finally {
    await test.prisma.$executeRawUnsafe(
      `ALTER TABLE "${table}" RENAME COLUMN "moved" TO "${column}"`,
    );
  }
}

it("logs auth requests and their failures without the email, link, token or cookie", async () => {
  const server = test.app.getHttpServer();
  const requestLink = () =>
    request(server)
      .post("/api/auth/sign-in/magic-link")
      .set("x-request-id", "req-auth")
      .send({ email: EMAIL, callbackURL: "/", errorCallbackURL: "/login" });
  await requestLink().expect(200);
  const link = lastMagicLink(test);
  const signedIn = await request(server).get(link).expect(302);
  await request(server).get(link).expect(302);
  const cookie = cookieHeader(signedIn);

  await withoutColumn("session", "userAgent", () =>
    request(server).get("/api/auth/get-session").set("cookie", cookie).expect(500),
  );
  await withoutColumn("verification", "value", () =>
    requestLink().expect(500, {
      type: "about:blank",
      title: "Internal Server Error",
      status: 500,
      code: "INTERNAL_SERVER_ERROR",
    }),
  );

  const output = streamWrite.mock.results.map(({ value }) => String(value)).join("");
  expect(output).toContain('"requestId":"req-auth"');
  expect(output).toContain('"path":"/api/auth/magic-link/verify"');
  expect(output).toContain('"context":"BetterAuth"');
  expect(output).toContain('"context":"AllExceptionsFilter"');
  const token = /token=(\w+)/.exec(link)?.[1] as string;
  const sessionToken = /session_token=([^.%;]+)/.exec(cookie)?.[1] as string;
  for (const secret of [EMAIL, token, sessionToken]) expect(output).not.toContain(secret);
  // Better Auth prints there what it does not send to the logger, past our redaction.
  expect(consoleError).not.toHaveBeenCalled();
});
