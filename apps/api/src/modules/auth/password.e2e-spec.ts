import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { totpCode, wrongTotpCode } from "../../../test/authenticator-app";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { cookieHeader, setCookies, signIn } from "../../../test/sign-in";

const WEB_ORIGIN = "http://localhost:3000";
const PASSWORD = "test-password-1";
const NEW_PASSWORD = "test-password-2";
const MINUTE = 60_000;

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp();
});

afterAll(() => test.app.close());

afterEach(() => {
  vi.useRealTimers();
});

const http = () => request(test.app.getHttpServer());

const post = (path: string, body: object, cookie = "") =>
  http().post(`/api/auth/${path}`).set({ cookie, origin: WEB_ORIGIN }).send(body);

const signUp = (email: string, body: object = {}) =>
  post("sign-up/email", { name: "", email, password: PASSWORD, callbackURL: "/donor", ...body });

const passwordSignIn = (email: string, password = PASSWORD) =>
  post("sign-in/email", { email, password });

const requestReset = (email: string) =>
  post("request-password-reset", { email, redirectTo: "/donor" });

const emailsTo = (email: string) => test.mail.sent.filter(({ to }) => to === email);

/** The link of the newest email to the address. Some are sent after the response. */
async function lastLink(email: string, path: string): Promise<URL> {
  return vi.waitFor(() => {
    const href = /href="([^"]+)"/.exec(emailsTo(email).at(-1)?.html ?? "")?.[1];
    const link = new URL((href ?? "").replaceAll("&amp;", "&"));
    expect(link.origin + link.pathname).toBe(WEB_ORIGIN + path);
    return link;
  });
}

async function confirm(email: string) {
  const { pathname, search } = await lastLink(email, "/api/auth/verify-email");
  return http()
    .get(pathname + search)
    .expect(302);
}

async function resetToken(email: string): Promise<string> {
  await requestReset(email).expect(200);
  return (await lastLink(email, "/reset-password")).searchParams.get("token") as string;
}

const reset = (token: string, newPassword = NEW_PASSWORD) =>
  post("reset-password", { token, newPassword });

async function getSession(cookie: string) {
  return (await http().get("/api/auth/get-session").set({ cookie }).expect(200)).body as unknown;
}

const storedUser = (email: string) =>
  test.prisma.user.findUniqueOrThrow({
    where: { email },
    include: { accounts: true, sessions: true },
  });

describe("the pledges of a guest", () => {
  /** Two pledges with one address: a guest's and one that already belongs to somebody else. */
  async function createPledges(donorEmail: string) {
    const { id: schoolId } = await createSchool(test.prisma);
    const { id: programId } = await createProgram(test.prisma, { schoolId });
    const { id: roundId } = await createRound(test.prisma, { programId });
    const { id: ownerId } = await createUser(test.prisma);
    const guest = await createPledge(test.prisma, { roundId, donorEmail });
    const owned = await createPledge(test.prisma, { roundId, donorEmail, donorUserId: ownerId });
    const unrelated = await createPledge(test.prisma, { roundId });
    const donorsOf = async () => {
      const pledges = await test.prisma.pledge.findMany({ where: { roundId } });
      return [guest, owned, unrelated].map(
        ({ id }) => pledges.find((pledge) => pledge.id === id)?.donorUserId,
      );
    };
    return { ownerId, donorsOf };
  }

  it("join the account that a sign-in link creates, whatever the case of the address", async () => {
    const { ownerId, donorsOf } = await createPledges("link-donor@example.com");

    await signIn(test, "Link-Donor@Example.com");

    const { id } = await storedUser("link-donor@example.com");
    expect(await donorsOf()).toEqual([id, ownerId, null]);
  });

  it("join an account with a password only after the address is confirmed", async () => {
    const email = "password-donor@example.com";
    const { ownerId, donorsOf } = await createPledges(email);

    await signUp(email).expect(200);
    expect(await donorsOf()).toEqual([null, ownerId, null]);
    await confirm(email);

    expect(await donorsOf()).toEqual([(await storedUser(email)).id, ownerId, null]);
  });

  it.each([
    ["a sign-in link", (email: string) => signIn(test, email)],
    ["a new password", async (email: string) => reset(await resetToken(email)).expect(200)],
  ])("join an unconfirmed account when %s proves the address", async (name, prove) => {
    const email = `${name.replaceAll(" ", "-")}@example.com`;
    const { ownerId, donorsOf } = await createPledges(email);
    await signUp(email).expect(200);

    await prove(email);

    expect(await donorsOf()).toEqual([(await storedUser(email)).id, ownerId, null]);
  });

  it("do not join an existing account when its owner signs in", async () => {
    const { email } = await createUser(test.prisma);
    const { ownerId, donorsOf } = await createPledges(email);

    await signIn(test, email);

    expect(await donorsOf()).toEqual([null, ownerId, null]);
  });

  it("do not join a confirmed account when something else about it changes", async () => {
    const { email } = await createUser(test.prisma);
    const cookie = cookieHeader(await signIn(test, email));
    const { ownerId, donorsOf } = await createPledges(email);

    const enabled = await post("two-factor/enable", {}, cookie).expect(200);
    const { totpURI } = enabled.body as { totpURI: string };
    await post("two-factor/verify-totp", { code: totpCode(totpURI) }, cookie).expect(200);

    expect(await storedUser(email)).toMatchObject({ twoFactorEnabled: true });
    expect(await donorsOf()).toEqual([null, ownerId, null]);
  });
});

describe("registration", () => {
  it("opens a session only after the address is confirmed", async () => {
    const email = "new@example.com";
    const response = await signUp(email).expect(200);
    expect(setCookies(response)).toEqual([]);

    const confirmed = await confirm(email);

    expect(confirmed.headers.location).toBe("/donor");
    expect(await getSession(cookieHeader(confirmed))).toMatchObject({
      user: { email, emailVerified: true },
    });
    const signedIn = await passwordSignIn(email).expect(200);
    expect(await getSession(cookieHeader(signedIn))).toMatchObject({ user: { email } });
  });

  it("stores neither the password nor a name", async () => {
    const email = "private@example.com";
    await signUp(email, { name: "Test Name", image: "https://example.com/a.png" }).expect(200);

    const user = await storedUser(email);

    expect(user).toMatchObject({
      name: "",
      image: null,
      accounts: [{ providerId: "credential" }],
    });
    expect(user.accounts[0]?.password).toBeTruthy();
    expect(JSON.stringify(user)).not.toContain(PASSWORD);
  });

  it.each([
    ["too short", "short-pw1", "PASSWORD_TOO_SHORT"],
    ["too long", "a".repeat(129), "PASSWORD_TOO_LONG"],
  ])("refuses a password that is %s", async (_name, password, code) => {
    const response = await signUp("refused@example.com", { password }).expect(400);
    expect(response.body).toMatchObject({ code });
  });

  it("does not tell that the address has an account, and changes nothing in it", async () => {
    const { email } = await createUser(test.prisma);

    const profile = { name: "Test Name", image: "https://example.com/a.png" };
    const existing = await signUp(email, profile).expect(200);
    const unknown = await signUp("unknown@example.com", profile).expect(200);

    const own = {
      id: expect.any(String) as string,
      email: expect.any(String) as string,
      createdAt: expect.any(String) as string,
      updatedAt: expect.any(String) as string,
    };
    const { user } = unknown.body as { user: object };
    expect(existing.body).toEqual({ token: null, user: { ...user, ...own } });
    expect(Object.keys((existing.body as { user: object }).user).sort()).toEqual(
      Object.keys(user).sort(),
    );
    await lastLink(email, "/forgot-password");
    expect((await storedUser(email)).accounts).toEqual([]);
    await passwordSignIn(email).expect(401);
  });
});

describe("signing in with a password", () => {
  it("sends a new confirmation link until the address is confirmed", async () => {
    const email = "unconfirmed@example.com";
    await signUp(email).expect(200);

    const wrong = await passwordSignIn(email, "wrong-password").expect(401);
    expect(wrong.body).toMatchObject({ code: "INVALID_EMAIL_OR_PASSWORD" });
    expect(emailsTo(email)).toHaveLength(1);

    const response = await passwordSignIn(email).expect(403);
    expect(response.body).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    expect(setCookies(response)).toEqual([]);
    expect(emailsTo(email)).toHaveLength(2);
    await confirm(email);
    await passwordSignIn(email).expect(200);
  });

  it("answers the same for a wrong password and for an unknown address", async () => {
    const email = "known@example.com";
    await signUp(email).expect(200);

    const wrong = await passwordSignIn(email, "wrong-password").expect(401);
    const unknown = await passwordSignIn("nobody@example.com").expect(401);

    expect(wrong.body).toEqual(unknown.body);
  });

  it("is paused for the address after ten wrong passwords, also in parallel", async () => {
    const email = "guessed@example.com";
    await signUp(email).expect(200);
    await confirm(email);

    const responses = await Promise.all(
      Array.from({ length: 14 }, (_, index) =>
        passwordSignIn(index % 2 ? email : email.toUpperCase(), "wrong-password"),
      ),
    );
    expect(responses.filter(({ status }) => status === 401)).toHaveLength(10);
    expect(responses.filter(({ status }) => status === 429)).toHaveLength(4);

    const paused = await passwordSignIn(email).expect(429);
    expect(paused.body).toMatchObject({ code: "TOO_MANY_PASSWORD_ATTEMPTS" });
    await passwordSignIn("somebody-else@example.com").expect(401);
    // The owner still has another way in.
    await signIn(test, email);

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 15 * MINUTE + 1_000 });
    await passwordSignIn(email).expect(200);
  });

  it("counts wrong passwords from zero after the right one", async () => {
    const email = "forgetful@example.com";
    await signUp(email).expect(200);
    await confirm(email);

    for (let round = 0; round < 2; round += 1) {
      await Promise.all(
        Array.from({ length: 9 }, () => passwordSignIn(email, "wrong-password").expect(401)),
      );
      await passwordSignIn(email).expect(200);
    }
  });
});

describe("an address that somebody else registered first", () => {
  it("does not keep their password after its owner signs in with a link", async () => {
    const email = "claimed@example.com";
    await signUp(email).expect(200);

    await signIn(test, email);

    await passwordSignIn(email).expect(401);
  });

  it("does not keep their password or Google account after its owner sets a password", async () => {
    const email = "reclaimed@example.com";
    await signUp(email).expect(200);
    const { id: userId } = await storedUser(email);
    await test.prisma.account.create({
      data: { id: "foreign-account", accountId: "foreign", providerId: "google", userId },
    });

    await reset(await resetToken(email)).expect(200);

    await passwordSignIn(email).expect(401);
    await passwordSignIn(email, NEW_PASSWORD).expect(200);
    expect(await storedUser(email)).toMatchObject({
      emailVerified: true,
      accounts: [{ providerId: "credential" }],
    });
  });
});

describe("choosing a new password", () => {
  it("gives a password to a user who only used links, and ends the other sessions", async () => {
    const email = "links@example.com";
    const before = cookieHeader(await signIn(test, email));
    await requestReset(email).expect(200);
    const link = await lastLink(email, "/reset-password");
    expect(link.searchParams.get("callbackURL")).toBe("/donor");

    await reset(link.searchParams.get("token") as string).expect(200);

    expect(await getSession(before)).toBeNull();
    await passwordSignIn(email, NEW_PASSWORD).expect(200);
  });

  it("keeps the linked Google account of a confirmed user", async () => {
    const { id: userId, email } = await createUser(test.prisma);
    await test.prisma.account.create({
      data: { id: "own-account", accountId: "own", providerId: "google", userId },
    });

    await reset(await resetToken(email)).expect(200);

    const { accounts } = await storedUser(email);
    expect(accounts.map(({ providerId }) => providerId).sort()).toEqual(["credential", "google"]);
  });

  it("works once and for an hour", async () => {
    const { email } = await createUser(test.prisma);
    const used = await resetToken(email);
    await reset(used).expect(200);
    const again = await reset(used).expect(400);
    expect(again.body).toMatchObject({ code: "INVALID_TOKEN" });

    const late = await resetToken(email);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 60 * MINUTE + 1_000 });
    await reset(late).expect(400);
  });

  it("stores the token of the link only as a hash", async () => {
    const { id, email } = await createUser(test.prisma);
    const token = await resetToken(email);

    const stored = await test.prisma.verification.findMany({ where: { value: id } });

    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  it("does not tell that nobody has the address", async () => {
    const { email } = await createUser(test.prisma);
    const known = await requestReset(email).expect(200);
    const unknown = await requestReset("nobody-here@example.com").expect(200);
    expect(known.body).toEqual(unknown.body);
    expect(emailsTo("nobody-here@example.com")).toEqual([]);
  });

  it("never sends the token to another site", async () => {
    const { email } = await createUser(test.prisma);

    await post("request-password-reset", { email, redirectTo: "https://evil.example/x" });

    // `lastLink` checks the site and the page.
    expect((await lastLink(email, "/reset-password")).searchParams.get("token")).toBeTruthy();
  });
});

describe("a user with 2FA", () => {
  async function createOperator() {
    const user = await createUser(test.prisma, { platformRole: "OPERATOR" });
    await reset(await resetToken(user.email)).expect(200);
    const cookie = await sessionCookie(await createSession(test.prisma, { userId: user.id }));
    return { email: user.email, cookie };
  }

  const enable = (cookie: string, body: object = {}) => post("two-factor/enable", body, cookie);

  it("turns it on with the password", async () => {
    const { cookie } = await createOperator();

    const missing = await enable(cookie).expect(400);
    expect(missing.body).toMatchObject({ code: "INVALID_PASSWORD" });
    await enable(cookie, { password: "wrong-password" }).expect(400);

    await enable(cookie, { password: NEW_PASSWORD }).expect(200);
  });

  it("gets a verified session only after the password and the code", async () => {
    const { email, cookie } = await createOperator();
    const { totpURI } = (await enable(cookie, { password: NEW_PASSWORD }).expect(200)).body as {
      totpURI: string;
    };
    await post("two-factor/verify-totp", { code: totpCode(totpURI) }, cookie).expect(200);

    const asked = await passwordSignIn(email, NEW_PASSWORD).expect(200);
    expect(asked.body).toMatchObject({ twoFactorRedirect: true });
    const challenge = cookieHeader(asked);
    expect(await getSession(challenge)).toBeNull();
    await post("two-factor/verify-totp", { code: wrongTotpCode(totpURI) }, challenge).expect(401);

    const passed = await post(
      "two-factor/verify-totp",
      { code: totpCode(totpURI) },
      challenge,
    ).expect(200);

    expect(await getSession(cookieHeader(passed))).toMatchObject({
      session: { twoFactorVerified: true },
      user: { email },
    });
  });
});

it.each(["change-password", "verify-password", "send-verification-email"])(
  "has no /%s",
  async (path) => {
    const cookie = cookieHeader(await signIn(test, "paths@example.com"));
    await post(path, {}, cookie).expect(404);
  },
);
