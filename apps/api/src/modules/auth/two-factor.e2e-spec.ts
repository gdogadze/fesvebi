import { Controller, Get, Module } from "@nestjs/common";
import request, { type Response } from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { totpCode, wrongTotpCode } from "../../../test/authenticator-app";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { cookieHeader, signIn } from "../../../test/sign-in";
import { RequirePlatformRole } from "../../common/decorators/require-platform-role.decorator";
import type { User } from "../../generated/prisma/client";

const MINUTE = 60_000;

@Controller("probe")
class ProbeController {
  @Get()
  @RequirePlatformRole("OPERATOR")
  open() {
    return { open: true };
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp({}, [ProbeModule]);
});

afterAll(() => test.app.close());

afterEach(() => {
  vi.useRealTimers();
});

const http = () => request(test.app.getHttpServer());

const visit = (cookie: string) => http().get("/api/v1/probe").set("cookie", cookie);

function post(path: string, cookie: string, body: object = {}) {
  return http()
    .post(`/api/auth/${path}`)
    .set({ cookie, origin: "http://localhost:3000" })
    .send(body);
}

const verifyTotp = (cookie: string, code: string) =>
  post("two-factor/verify-totp", cookie, { code });

const verifyBackupCode = (cookie: string, code: string) =>
  post("two-factor/verify-backup-code", cookie, { code });

const createOperator = () => createUser(test.prisma, { platformRole: "OPERATOR" });

/** Another browser of the user, for example after a new sign-in link. */
async function openSession({ id: userId }: User) {
  return sessionCookie(await createSession(test.prisma, { userId }));
}

interface Setup {
  totpURI: string;
  backupCodes: [string, ...string[]];
}

async function startSetup(cookie: string): Promise<Setup> {
  return (await post("two-factor/enable", cookie).expect(200)).body as Setup;
}

/** Turns 2FA on. `cookie` is the session it was done in. */
async function setUp(user: User) {
  const before = await openSession(user);
  const setup = await startSetup(before);
  const response = await verifyTotp(before, totpCode(setup.totpURI)).expect(200);
  return { ...setup, cookie: cookieHeader(response) };
}

async function expectTwoFactorRequired(cookie: string) {
  await visit(cookie).expect(403, {
    type: "about:blank",
    title: "Forbidden",
    status: 403,
    code: "TWO_FACTOR_REQUIRED",
  });
}

const expectCode = (response: Response, code: string) =>
  expect(response.body).toMatchObject({ code });

describe("turning 2FA on", () => {
  it("opens the operator endpoints in the session that proved it has the secret", async () => {
    const user = await createOperator();
    const cookie = await openSession(user);
    await expectTwoFactorRequired(cookie);

    const { totpURI, backupCodes } = await startSetup(cookie);
    expect(decodeURIComponent(totpURI)).toContain(`otpauth://totp/Fesvebi:${user.email}?`);
    expect(backupCodes).toHaveLength(10);
    await expectTwoFactorRequired(cookie);

    const verified = await verifyTotp(cookie, totpCode(totpURI)).expect(200);

    await visit(cookieHeader(verified)).expect(200);
    await visit(cookie).expect(401);
  });

  it("keeps the chosen school of a member of several", async () => {
    const { id: userId } = await createOperator();
    const schools = [await createSchool(test.prisma), await createSchool(test.prisma)] as const;
    for (const { organizationId } of schools) {
      await createMember(test.prisma, { organizationId, userId, role: "SCHOOL_ADMIN" });
    }
    const activeOrganizationId = schools[1].organizationId;
    const cookie = await sessionCookie(
      await createSession(test.prisma, { userId, activeOrganizationId }),
    );
    const { totpURI } = await startSetup(cookie);

    await verifyTotp(cookie, totpCode(totpURI)).expect(200);

    expect(await test.prisma.session.findMany({ where: { userId } })).toMatchObject([
      { activeOrganizationId, twoFactorVerified: true },
    ]);
  });

  it("stores neither the secret nor the backup codes as plain text", async () => {
    const user = await createOperator();
    const { totpURI, backupCodes } = await setUp(user);

    const stored = await test.prisma.twoFactor.findUniqueOrThrow({ where: { userId: user.id } });

    expect(stored.secret).not.toContain(new URL(totpURI).searchParams.get("secret"));
    for (const code of backupCodes) expect(stored.backupCodes).not.toContain(code);
  });

  it("does not open the endpoints after a wrong code", async () => {
    const cookie = await openSession(await createOperator());
    const { totpURI } = await startSetup(cookie);

    expectCode(await verifyTotp(cookie, wrongTotpCode(totpURI)).expect(401), "INVALID_CODE");

    await expectTwoFactorRequired(cookie);
  });

  it("cannot be done again while 2FA is on, not even in another session", async () => {
    const user = await createOperator();
    await setUp(user);

    const response = await post("two-factor/enable", await openSession(user)).expect(400);

    expectCode(response, "TOTP_ALREADY_ENABLED");
  });

  it("does not verify a session that used a backup code before 2FA was on", async () => {
    const user = await createOperator();
    const early = await openSession(user);
    const { backupCodes } = await startSetup(early);
    await verifyBackupCode(early, backupCodes[0]).expect(200);

    await setUp(user);

    await expectTwoFactorRequired(early);
  });
});

describe("a new session of an operator with 2FA", () => {
  it("needs a code from the app, also after a real sign-in link", async () => {
    const user = await createOperator();
    const { totpURI } = await setUp(user);

    const cookie = cookieHeader(await signIn(test, user.email));
    await expectTwoFactorRequired(cookie);
    await verifyTotp(cookie, totpCode(totpURI)).expect(200);

    await visit(cookie).expect(200);
  });

  it("does not verify the other sessions of the user", async () => {
    const user = await createOperator();
    const { totpURI } = await setUp(user);
    const [first, second] = [await openSession(user), await openSession(user)];

    await verifyTotp(first, totpCode(totpURI)).expect(200);

    await visit(first).expect(200);
    await expectTwoFactorRequired(second);
  });

  it("accepts each backup code once", async () => {
    const user = await createOperator();
    const { backupCodes } = await setUp(user);
    const [first, second] = [await openSession(user), await openSession(user)];

    await verifyBackupCode(first, backupCodes[0]).expect(200);
    const again = await verifyBackupCode(second, backupCodes[0]).expect(401);

    expectCode(again, "INVALID_BACKUP_CODE");
    await visit(first).expect(200);
    await expectTwoFactorRequired(second);
  });

  it.each(["get-totp-uri", "generate-backup-codes", "disable"])(
    "cannot go around the code with /two-factor/%s",
    async (path) => {
      const user = await createOperator();
      await setUp(user);
      const cookie = await openSession(user);

      for (const variant of [path, `${path}/`, `/${path}`, `./${path}`, path.toUpperCase()]) {
        await post(`two-factor/${variant}`, cookie).expect(404);
      }

      await expectTwoFactorRequired(cookie);
      expect(await test.prisma.twoFactor.count({ where: { userId: user.id } })).toBe(1);
    },
  );

  it("cannot mark itself as verified", async () => {
    const user = await createOperator();
    await setUp(user);
    const cookie = await openSession(user);

    await post("update-session", cookie, { twoFactorVerified: true }).expect(400);
    await post("update-user", cookie, { twoFactorEnabled: true }).expect(404);

    await expectTwoFactorRequired(cookie);
  });
});

describe("wrong codes", () => {
  it("pause the checks for 15 minutes after ten in a row, in every session", async () => {
    const user = await createOperator();
    const { totpURI, backupCodes } = await setUp(user);
    const [first, second] = [await openSession(user), await openSession(user)];
    for (let tries = 0; tries < 5; tries += 1) {
      await verifyTotp(first, wrongTotpCode(totpURI)).expect(401);
      await verifyBackupCode(second, "wrong-wrong").expect(401);
    }

    const locked = await verifyTotp(first, totpCode(totpURI)).expect(429);
    expectCode(locked, "ACCOUNT_TEMPORARILY_LOCKED");
    await verifyBackupCode(second, backupCodes[0]).expect(429);
    await expectTwoFactorRequired(first);

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 15 * MINUTE });
    await verifyTotp(first, totpCode(totpURI)).expect(200);
    await visit(first).expect(200);
  });

  it("are counted from zero after a correct one", async () => {
    const user = await createOperator();
    const { totpURI } = await setUp(user);
    const cookie = await openSession(user);

    for (let rounds = 0; rounds < 2; rounds += 1) {
      for (let tries = 0; tries < 9; tries += 1) {
        await verifyTotp(cookie, wrongTotpCode(totpURI)).expect(401);
      }
      await verifyTotp(cookie, totpCode(totpURI)).expect(200);
    }
  });

  it("cannot pass the limit in parallel", async () => {
    const user = await createOperator();
    const { totpURI } = await setUp(user);
    const cookie = await openSession(user);

    const responses = await Promise.all(
      Array.from({ length: 20 }, () => verifyTotp(cookie, wrongTotpCode(totpURI))),
    );

    expect(responses.filter(({ status }) => status === 401)).toHaveLength(10);
    expect(responses.filter(({ status }) => status === 429)).toHaveLength(10);
  });
});

describe("a code without 2FA or without a session", () => {
  it("is refused", async () => {
    const cookie = await openSession(await createOperator());

    expectCode(await verifyTotp(cookie, "000000").expect(400), "TOTP_NOT_ENABLED");
    await verifyTotp("", "000000").expect(401);
  });
});

it("gives a donor with 2FA no access to the operator endpoints", async () => {
  const { cookie } = await setUp(await createUser(test.prisma));

  const response = await visit(cookie).expect(403);

  expectCode(response, "FORBIDDEN");
});
