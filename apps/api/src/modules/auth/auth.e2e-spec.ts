import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createPledge } from "../../../test/factories/pledge.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { cookieHeader, lastMagicLink, setCookies, signIn } from "../../../test/sign-in";
import { AuthService } from "./auth.service";

const WEB_ORIGIN = "http://localhost:3000";
const DAY_SECONDS = 24 * 60 * 60;

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp();
});

afterAll(() => test.app.close());

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const http = (app: TestApp = test) => request(app.app.getHttpServer());

function requestLink(email: string, body: object = {}) {
  return http()
    .post("/api/auth/sign-in/magic-link")
    .send({ email, ...body });
}

function getSession(cookie: string, app: TestApp = test) {
  return http(app).get("/api/auth/get-session").set("cookie", cookie).expect(200);
}

function storedUser(email: string) {
  return test.prisma.user.findUniqueOrThrow({
    where: { email },
    include: { members: true, accounts: true, sessions: true },
  });
}

describe("magic link", () => {
  it("sends a Georgian email whose link signs in on the web origin", async () => {
    await requestLink("link@example.com", {
      callbackURL: "/donor/donations",
      errorCallbackURL: "/login",
    }).expect(200);

    const message = test.mail.sent.at(-1);
    expect(message).toMatchObject({ to: "link@example.com", subject: "ფესვებზე შესვლა" });
    expect(message?.html).toContain(`href="${WEB_ORIGIN}/api/auth/magic-link/verify?token=`);

    const response = await http().get(lastMagicLink(test)).expect(302);

    expect(response.headers.location).toBe(`${WEB_ORIGIN}/donor/donations`);
    const session = await getSession(cookieHeader(response));
    expect(session.body).toMatchObject({
      user: { email: "link@example.com", emailVerified: true },
    });
  });

  it("works only once", async () => {
    await requestLink("once@example.com", {
      callbackURL: "/",
      errorCallbackURL: "/login?callbackURL=%2Fdonor",
    });
    const link = lastMagicLink(test);
    await http().get(link).expect(302);

    const second = await http().get(link).expect(302);

    expect(second.headers.location).toBe(
      `${WEB_ORIGIN}/login?callbackURL=%2Fdonor&error=INVALID_TOKEN`,
    );
    expect(setCookies(second)).toEqual([]);
  });

  it("stops working after five minutes", async () => {
    await requestLink("late@example.com", { errorCallbackURL: "/login" });
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 5 * 60_000 + 1_000 });

    const response = await http().get(lastMagicLink(test)).expect(302);

    expect(response.headers.location).toBe(`${WEB_ORIGIN}/login?error=INVALID_TOKEN`);
    expect(await test.prisma.user.count({ where: { email: "late@example.com" } })).toBe(0);
  });

  it("is not stored in a usable form", async () => {
    await requestLink("hashed@example.com");
    const token = new URL(lastMagicLink(test), WEB_ORIGIN).searchParams.get("token") as string;

    const stored = JSON.stringify(await test.prisma.verification.findMany());

    expect(stored).toContain("hashed@example.com");
    expect(stored).not.toContain(token);
  });

  it("stores no name that the request carries", async () => {
    const email = "named@example.com";
    await requestLink(email, { name: "Test Name" }).expect(200);

    const [stored, ...others] = await test.prisma.verification.findMany({
      where: { value: { contains: email } },
    });

    expect(others).toEqual([]);
    expect(JSON.parse(stored?.value ?? "")).toEqual({ type: "magic-link", email });
  });

  it("rejects an invalid email", async () => {
    const sentBefore = test.mail.sent.length;
    await requestLink("not-an-email").expect(400);
    expect(test.mail.sent).toHaveLength(sentBefore);
  });
});

describe("session cookie", () => {
  const sessionCookie = (cookies: string[]) =>
    cookies.find((cookie) => cookie.includes("session_token=")) ?? "";

  it("is HttpOnly and SameSite=Lax and lasts 30 days", async () => {
    const cookie = sessionCookie(setCookies(await signIn(test, "cookie@example.com")));

    expect(cookie).toMatch(/; HttpOnly/i);
    expect(cookie).toMatch(/; SameSite=Lax/i);
    expect(cookie).toMatch(/; Path=\//i);
    expect(cookie).toContain(`; Max-Age=${30 * DAY_SECONDS}`);
    expect(cookie).not.toMatch(/; Domain=/i);
    // Local development has no https.
    expect(cookie).not.toMatch(/; Secure/i);
  });

  it("is Secure when the web origin uses https", async () => {
    const deployed = await createTestApp({ BETTER_AUTH_URL: "https://fesvebi.example" });
    try {
      const cookie = sessionCookie(setCookies(await signIn(deployed, "secure@example.com")));
      expect(cookie).toMatch(/^__Secure-.+; Secure/i);
      expect(cookie).toMatch(/; HttpOnly/i);
      expect(cookie).toMatch(/; SameSite=Lax/i);
    } finally {
      await deployed.app.close();
    }
  });

  it("stops working after 30 days without a visit", async () => {
    const cookie = cookieHeader(await signIn(test, "expiring@example.com"));
    const signedInAt = Date.now();

    vi.useFakeTimers({ toFake: ["Date"], now: signedInAt + 29 * DAY_SECONDS * 1_000 });
    expect(
      (await http().get("/api/auth/get-session?disableRefresh=true").set("cookie", cookie)).body,
    ).not.toBeNull();

    vi.setSystemTime(signedInAt + 30 * DAY_SECONDS * 1_000 + 1_000);
    expect((await getSession(cookie)).body).toBeNull();
  });

  it("stops working after signing out", async () => {
    const cookie = cookieHeader(await signIn(test, "leaving@example.com"));

    const response = await http()
      .post("/api/auth/sign-out")
      .set({ cookie, origin: WEB_ORIGIN })
      .expect(200);

    expect(sessionCookie(setCookies(response))).toContain("Max-Age=0");
    expect((await getSession(cookie)).body).toBeNull();
  });
});

describe("a self-registered user", () => {
  it("is a donor: no platform role and no school", async () => {
    await requestLink("New.Donor@example.com", { name: "Test Name" }).expect(200);
    await http().get(lastMagicLink(test)).set("user-agent", "Test Browser").expect(302);

    expect(await storedUser("new.donor@example.com")).toMatchObject({
      platformRole: null,
      members: [],
      name: "",
      image: null,
      sessions: [{ ipAddress: "", userAgent: null, activeOrganizationId: null }],
    });
  });

  it("cannot get a platform role through any sign-up, sign-in or update", async () => {
    const email = "climber@example.com";
    const role = { platformRole: "OPERATOR" };
    await requestLink(email, { ...role, metadata: role }).expect(200);
    const cookie = cookieHeader(await http().get(lastMagicLink(test)).expect(302));
    const headers = { cookie, origin: WEB_ORIGIN };

    await http()
      .post("/api/auth/update-user")
      .set(headers)
      .send({ name: "Test", image: "https://example.com/picture.png", ...role })
      .expect(404);
    await http().post("/api/auth/update-session").set(headers).send(role).expect(400);
    await http()
      .post("/api/auth/sign-up/email")
      .send({ email: "other@example.com", password: "long-password", name: "Test", ...role })
      .expect(400);

    expect(await test.prisma.user.count({ where: { platformRole: { not: null } } })).toBe(0);
    expect(await test.prisma.user.count({ where: { email: "other@example.com" } })).toBe(0);
    expect(await storedUser(email)).toMatchObject({ name: "", platformRole: null });
  });

  it("cannot create a school", async () => {
    const cookie = cookieHeader(await signIn(test, "founder@example.com"));

    await http()
      .post("/api/auth/organization/create")
      .set({ cookie, origin: WEB_ORIGIN })
      .send({ name: "Test school", slug: "test-school" })
      .expect(403);

    expect(await test.prisma.organization.count()).toBe(0);
    expect(await test.prisma.member.count()).toBe(0);
  });
});

describe("school roles", () => {
  const roles = ["SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT"] as const;

  it.each(roles)("%s cannot change the school or its members past our own API", async (role) => {
    const email = `${role.toLowerCase()}@example.com`;
    const cookie = cookieHeader(await signIn(test, email));
    const { id: userId } = await storedUser(email);
    const organizationId = `test-organization-${role}`;
    await test.prisma.organization.create({
      data: {
        id: organizationId,
        name: "Test school",
        slug: organizationId.toLowerCase(),
        createdAt: new Date(),
        members: { create: { id: organizationId, userId, role, createdAt: new Date() } },
      },
    });
    const post = (path: string, body: object) =>
      http()
        .post(`/api/auth/organization/${path}`)
        .set({ cookie, origin: WEB_ORIGIN })
        .send({ organizationId, ...body });

    await post("invite-member", { email: "invited@example.com", role }).expect(403);
    await post("update", { data: { name: "Renamed" } }).expect(403);
    await post("delete", {}).expect(403);

    expect(
      await test.prisma.organization.findUnique({ where: { id: organizationId } }),
    ).toMatchObject({ name: "Test school" });
    expect(await test.prisma.invitation.count()).toBe(0);
  });

  it("are the only ones the database accepts", async () => {
    await expect(
      test.prisma.$executeRaw`
        INSERT INTO "member" ("id", "organizationId", "userId", "role", "createdAt")
        VALUES ('test-member', 'test-organization', 'test-user', 'owner', now())`,
    ).rejects.toThrow(/invalid input value for enum "SchoolRole"/);
  });
});

describe("Google", () => {
  const credentials = { GOOGLE_CLIENT_ID: "test-client-id", GOOGLE_CLIENT_SECRET: "test-secret" };

  function startSignIn(app: TestApp) {
    return http(app)
      .post("/api/auth/sign-in/social")
      .send({ provider: "google", callbackURL: "/donor", errorCallbackURL: "/login" });
  }

  it("is refused with a stable code when the credentials are not set", async () => {
    const response = await startSignIn(test).expect(404);
    expect(response.body).toMatchObject({ code: "PROVIDER_NOT_FOUND" });
  });

  it("signs in and stores only the email", async () => {
    const app = await createTestApp(credentials);
    try {
      const started = await startSignIn(app).expect(200);
      const { url } = started.body as { url: string };
      const google = new URL(url);
      expect(google.origin).toBe("https://accounts.google.com");
      expect(google.searchParams.get("scope")).toBe("openid email");
      expect(google.searchParams.has("include_granted_scopes")).toBe(false);
      expect(google.searchParams.get("redirect_uri")).toBe(
        `${WEB_ORIGIN}/api/auth/callback/google`,
      );
      stubGoogleTokens({
        sub: "test-google-id",
        email: "google@example.com",
        email_verified: true,
        name: "Test Name",
        picture: "https://example.com/picture.png",
      });

      const { id: schoolId } = await createSchool(app.prisma);
      const { id: programId } = await createProgram(app.prisma, { schoolId });
      const { id: roundId } = await createRound(app.prisma, { programId });
      await createPledge(app.prisma, { roundId, donorEmail: "google@example.com" });

      const state = google.searchParams.get("state");
      const response = await http(app)
        .get(`/api/auth/callback/google?code=test-code&state=${state}`)
        .set("cookie", cookieHeader(started))
        .expect(302);

      expect(response.headers.location).toMatch(/\/donor$/);
      const session = await getSession(cookieHeader(response), app);
      expect(session.body).toMatchObject({ user: { email: "google@example.com" } });
      const user = await app.prisma.user.findFirstOrThrow({ include: { accounts: true } });
      // What the donor pledged as a guest belongs to the new account.
      expect((await app.prisma.pledge.findFirstOrThrow()).donorUserId).toBe(user.id);
      expect(user).toMatchObject({
        name: "",
        image: null,
        platformRole: null,
        accounts: [
          {
            providerId: "google",
            accountId: "test-google-id",
            accessToken: null,
            refreshToken: null,
            idToken: null,
          },
        ],
      });
    } finally {
      await app.app.close();
    }
  });

  it("stores no tokens when an account changes, and cannot be linked in another way", async () => {
    const cookie = cookieHeader(await signIn(test, "linked@example.com"));
    const { id: userId } = await storedUser("linked@example.com");
    const { id } = await test.prisma.account.create({
      data: { id: "test-account", accountId: "test-id", providerId: "google", userId },
    });
    const { internalAdapter } = await test.app.get(AuthService).auth.$context;

    await internalAdapter.updateAccount(id, {
      accessToken: "test-access-token",
      refreshToken: "test-refresh-token",
      idToken: "test-id-token",
      scope: "openid,email",
    });
    await http()
      .post("/api/auth/link-social")
      .set({ cookie, origin: WEB_ORIGIN })
      .send({ provider: "google" })
      .expect(404);

    expect(await test.prisma.account.findMany({ where: { userId } })).toMatchObject([
      { accessToken: null, refreshToken: null, idToken: null, scope: "openid,email" },
    ]);
  });

  /** Answers the code exchange like Google. The ID token comes straight from Google over https. */
  function stubGoogleTokens(claims: object) {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const idToken = `${encode({ alg: "RS256" })}.${encode(claims)}.${encode({})}`;
    vi.stubGlobal("fetch", (input: string | URL | Request) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (!url.startsWith("https://oauth2.googleapis.com/token")) {
        return Promise.reject(new Error(`Unexpected request to ${url}`));
      }
      return Promise.resolve(
        Response.json({
          access_token: "test-access-token",
          refresh_token: "test-refresh-token",
          id_token: idToken,
          token_type: "Bearer",
          expires_in: 3600,
        }),
      );
    });
  }
});
