import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { totpCode } from "../../../test/authenticator-app";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createInvitation } from "../../../test/factories/invitation.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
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

const logged = () => streamWrite.mock.results.map(({ value }) => String(value)).join("");

/** Runs `work` while Better Auth's queries on `table`, which read every column, fail. */
async function withoutColumn(
  table: "session" | "verification" | "two_factor" | "invitation",
  column: "userAgent" | "value" | "backupCodes" | "role",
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

  const output = logged();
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

it("logs password requests without the email, the passwords and the tokens", async () => {
  const email = "logged-password@example.com";
  const [password, newPassword] = ["logged-password-1", "logged-password-2"];
  const post = (path: string, body: object) =>
    request(test.app.getHttpServer())
      .post(`/api/auth/${path}`)
      .set("origin", "http://localhost:3000")
      .send(body);
  const lastToken = () => /[?&;]token=([\w.-]+)/.exec(test.mail.sent.at(-1)?.html ?? "")?.[1];

  await post("sign-up/email", { name: "", email, password }).expect(200);
  const confirmationToken = lastToken() as string;
  await post("sign-up/email", { name: "", email, password }).expect(200);
  await post("sign-in/email", { email, password: newPassword }).expect(401);
  await post("sign-in/email", { email, password }).expect(403);
  await post("request-password-reset", { email }).expect(200);
  const resetToken = await vi.waitFor(() => {
    expect(test.mail.sent.at(-1)?.html).toContain("/reset-password?");
    return lastToken() as string;
  });
  await post("reset-password", { token: resetToken, newPassword }).expect(200);

  const output = logged();
  expect(output).toContain('"path":"/api/auth/reset-password"');
  for (const secret of [email, password, newPassword, confirmationToken, resetToken]) {
    expect(secret).toBeTruthy();
    expect(output).not.toContain(secret);
  }
  expect(consoleError).not.toHaveBeenCalled();
});

it("logs 2FA requests and their failures without the secret and the backup codes", async () => {
  const post = (path: string, cookie: string, body: object = {}) =>
    request(test.app.getHttpServer())
      .post(`/api/auth/two-factor/${path}`)
      .set({ cookie, origin: "http://localhost:3000" })
      .send(body);
  const { id: userId } = await createUser(test.prisma, { platformRole: "OPERATOR" });
  const before = await sessionCookie(await createSession(test.prisma, { userId }));
  const setup = (await post("enable", before).expect(200)).body as {
    totpURI: string;
    backupCodes: string[];
  };
  const code = totpCode(setup.totpURI);
  const cookie = cookieHeader(await post("verify-totp", before, { code }).expect(200));
  const backupCode = setup.backupCodes[0];
  await post("verify-backup-code", cookie, { code: backupCode }).expect(200);
  await withoutColumn("two_factor", "backupCodes", () =>
    post("verify-backup-code", cookie, { code: setup.backupCodes[1] }).expect(500),
  );

  const output = logged();
  expect(output).toContain('"path":"/api/auth/two-factor/verify-totp"');
  const secret = new URL(setup.totpURI).searchParams.get("secret") as string;
  for (const value of [secret, ...setup.backupCodes]) expect(output).not.toContain(value);
  expect(consoleError).not.toHaveBeenCalled();
});

it("logs the opening of an invitation and its failures without the token", async () => {
  const user = await createUser(test.prisma, { email: "logged-invited@example.com" });
  const { id: token } = await createInvitation(test.prisma, { email: user.email });
  const cookie = await sessionCookie(await createSession(test.prisma, { userId: user.id }));
  const server = test.app.getHttpServer();
  const view = () => request(server).get("/api/v1/invitation").query({ token }).set({ cookie });
  const accept = () =>
    request(server)
      .post("/api/auth/organization/accept-invitation")
      .set({ cookie, origin: "http://localhost:3000" })
      .send({ invitationId: token });

  await withoutColumn("invitation", "role", async () => {
    await view().expect(500);
    await accept().expect(500);
  });
  await view().expect(200);
  await accept().expect(200);
  await view().expect(409);

  const output = logged();
  expect(output).toContain('"path":"/api/v1/invitation"');
  expect(output).toContain('"path":"/api/auth/organization/accept-invitation"');
  for (const secret of [token, user.email]) expect(output).not.toContain(secret);
  expect(consoleError).not.toHaveBeenCalled();
});
