// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { sessionStoreClosed } from "@/features/auth/session-store-closed";

const EMAIL = "donor@example.com";
const PASSWORD = "test-password";
const { login, errors, twoFactor } = messages;

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

interface AuthRequest {
  path: string;
  body: unknown;
}
/** Answers of the API by path; everything else answers `null`, like a missing session. */
let answers: Record<string, () => Response | Promise<Response>>;
const requests: AuthRequest[] = [];

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input, location.origin);
  const path = url.pathname.replace("/api/auth", "");
  requests.push({ path, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
  return Promise.resolve(answers[path]?.() ?? Response.json(null));
}

const requestsTo = (path: string) => requests.filter((request) => request.path === path);

async function renderPanel(props: { callbackPath?: string; initialError?: string } = {}) {
  // The auth client keeps the session and `fetch` in module state, so every test gets a new one.
  const { LoginPanel } = await import("./login-panel");
  return render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <LoginPanel callbackPath="/login" {...props} />
    </NextIntlClientProvider>,
  );
}

function enterEmail(email: string) {
  fireEvent.change(screen.getByLabelText(login.email), { target: { value: email } });
}

function requestLink(email: string) {
  enterEmail(email);
  fireEvent.click(screen.getByRole("button", { name: login.sendLink }));
}

function submitPassword(password = PASSWORD) {
  enterEmail(EMAIL);
  fireEvent.change(screen.getByLabelText(login.password), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: login.submit }));
}

/** Lets the answers that already arrived reach the page. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

const liveText = () => document.querySelector("[aria-live=polite]")?.textContent;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("fetch", fakeFetch);
  answers = {};
  requests.length = 0;
  router.replace.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

afterAll(sessionStoreClosed);

describe("signing in with a password", () => {
  it("sends the email and the password, and stays blocked while the next page opens", async () => {
    answers["/sign-in/email"] = () => Response.json({ redirect: false, token: "t", user: {} });
    await renderPanel({ callbackPath: "/donor/donations" });

    submitPassword();

    await waitFor(() => expect(requestsTo("/sign-in/email")).toHaveLength(1));
    expect(requestsTo("/sign-in/email")[0]?.body).toEqual({
      email: EMAIL,
      password: PASSWORD,
      callbackURL: "/donor/donations",
    });
    await settle();
    const button = screen.getByRole("button", { name: login.submitting });
    expect(button.getAttribute("aria-disabled")).toBe("true");
  });

  it("asks for a missing password and sends nothing", async () => {
    await renderPanel();

    submitPassword("");

    expect((await screen.findByRole("alert")).textContent).toBe(login.passwordMissing);
    expect(document.activeElement).toBe(screen.getByLabelText(login.password));
    expect(requestsTo("/sign-in/email")).toEqual([]);
  });

  it.each([
    "INVALID_EMAIL_OR_PASSWORD",
    "EMAIL_NOT_VERIFIED",
    "TOO_MANY_PASSWORD_ATTEMPTS",
  ] as const)("explains %s", async (code) => {
    answers["/sign-in/email"] = () => Response.json({ code }, { status: 401 });
    await renderPanel();

    submitPassword();

    await waitFor(() => expect(liveText()).toBe(errors[code]));
    expect(
      screen.getByRole("button", { name: login.submit }).getAttribute("aria-disabled"),
    ).toBeNull();
  });

  it("asks a user with 2FA for a code before it goes on", async () => {
    answers["/sign-in/email"] = () =>
      Response.json({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    answers["/two-factor/verify-totp"] = () => Response.json({ token: "t", user: {} });
    await renderPanel({ callbackPath: "/operator/schools" });

    submitPassword();

    const code = await screen.findByLabelText(twoFactor.totpLabel);
    expect(router.replace).not.toHaveBeenCalled();
    fireEvent.change(code, { target: { value: "012345" } });
    fireEvent.click(screen.getByRole("button", { name: twoFactor.confirm }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/operator/schools"));
  });

  it("can start again instead of entering the code", async () => {
    answers["/sign-in/email"] = () => Response.json({ twoFactorRedirect: true });
    await renderPanel();
    submitPassword();

    fireEvent.click(await screen.findByRole("button", { name: login.twoFactorBack }));

    const field = screen.getByLabelText<HTMLInputElement>(login.password);
    expect(field.value).toBe("");
    expect(document.activeElement).toBe(field.form);
  });
});

describe("LoginPanel", () => {
  it("asks for a link that returns to the requested page and announces that it was sent", async () => {
    answers["/sign-in/magic-link"] = () => Response.json({ status: true });
    await renderPanel({ callbackPath: "/donor/donations" });

    requestLink(EMAIL);

    await waitFor(() => expect(liveText()).toBe(login.sent.replace("{email}", EMAIL)));
    expect(requestsTo("/sign-in/magic-link")).toEqual([
      {
        path: "/sign-in/magic-link",
        body: {
          email: EMAIL,
          callbackURL: "/donor/donations",
          errorCallbackURL: "/login?callbackURL=%2Fdonor%2Fdonations",
        },
      },
    ]);
  });

  it("ties the error of a wrong email to the field and sends nothing", async () => {
    await renderPanel();

    requestLink("not-an-email");

    const error = await screen.findByRole("alert");
    expect(error.textContent).toBe(login.emailInvalid);
    const field = screen.getByLabelText(login.email);
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toBe(error.id);
    expect(document.activeElement).toBe(field);
    expect(requestsTo("/sign-in/magic-link")).toEqual([]);
  });

  it("cannot be sent twice while a request is running", async () => {
    let finish: (response: Response) => void = () => {};
    answers["/sign-in/magic-link"] = () => new Promise((resolve) => (finish = resolve));
    await renderPanel();

    screen.getByRole("button", { name: login.sendLink }).focus();
    requestLink(EMAIL);

    const button = await screen.findByRole("button", { name: login.sending });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("button", { name: login.google }));
    await waitFor(() => expect(requestsTo("/sign-in/magic-link")).toHaveLength(1));
    await settle();
    expect(requests.filter(({ path }) => path.startsWith("/sign-in"))).toHaveLength(1);
    finish(Response.json({ status: true }));
    await screen.findByRole("button", { name: login.sendLink });
  });

  it.each([
    ["an error of the API", () => Response.json({ code: "SOMETHING_NEW" }, { status: 500 })],
    ["an unreachable API", () => Promise.reject(new TypeError("fetch failed"))],
  ])("offers to try again after %s", async (_name, answer) => {
    answers["/sign-in/magic-link"] = answer;
    await renderPanel();

    requestLink(EMAIL);

    await waitFor(() => expect(liveText()).toBe(login.failed));
  });

  it("explains that signing in with Google is off", async () => {
    answers["/sign-in/social"] = () =>
      Response.json({ code: "PROVIDER_NOT_FOUND" }, { status: 404 });
    await renderPanel({ callbackPath: "/donor" });

    fireEvent.click(screen.getByRole("button", { name: login.google }));

    await waitFor(() => expect(liveText()).toBe(errors.PROVIDER_NOT_FOUND));
    expect(requestsTo("/sign-in/social")[0]?.body).toMatchObject({
      provider: "google",
      callbackURL: "/donor",
      errorCallbackURL: "/login?callbackURL=%2Fdonor",
    });
  });

  it.each([
    ["INVALID_TOKEN", errors.INVALID_TOKEN],
    ["TOKEN_EXPIRED", errors.TOKEN_EXPIRED],
    ["account_not_linked", errors.account_not_linked],
    ["access_denied", login.failed],
  ])("explains why the visitor was sent back with %s", async (initialError, text) => {
    await renderPanel({ initialError });
    expect(liveText()).toBe(text);
    const describedBy = screen.getByLabelText(login.email).getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")?.textContent).toBe(text);
    expect(document.activeElement).toBe(document.body);
  });

  it("stays blocked while Google's page opens, but not when Back restores it", async () => {
    answers["/sign-in/social"] = () => Response.json({ url: "https://accounts.google.com" });
    await renderPanel();
    const button = screen.getByRole("button", { name: login.google });

    fireEvent.click(button);
    await waitFor(() => expect(requestsTo("/sign-in/social")).toHaveLength(1));
    await settle();
    expect(button.getAttribute("aria-disabled")).toBe("true");

    fireEvent(window, Object.assign(new Event("pageshow"), { persisted: true }));
    expect(button.getAttribute("aria-disabled")).toBeNull();
  });

  it("shows who is signed in and returns to the form after signing out", async () => {
    let session: object | null = { session: { id: "1" }, user: { id: "1", email: EMAIL } };
    answers["/get-session"] = () => Response.json(session);
    answers["/sign-out"] = () => {
      session = null;
      return Response.json({ success: true });
    };
    await renderPanel({ initialError: "INVALID_TOKEN" });

    expect(await screen.findByText(login.signedInAs.replace("{email}", EMAIL))).toBeTruthy();
    expect(screen.queryByLabelText(login.email)).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: login.signedInTitle }));

    fireEvent.click(screen.getByRole("button", { name: login.signOut }));

    expect(await screen.findByLabelText(login.email)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: login.title }));
    expect(liveText()).toBe("");
    expect(requestsTo("/sign-out")).toHaveLength(1);
  });

  it.each([
    [
      "an operator who has not passed 2FA to that step",
      { platformRole: "OPERATOR" },
      {},
      [login.twoFactor, "/operator/two-factor"],
    ],
    [
      "an operator who has passed it to the panel",
      { platformRole: "OPERATOR", twoFactorEnabled: true },
      { twoFactorVerified: true },
      [login.operatorPanel, "/operator/applications"],
    ],
    ["a donor nowhere", { platformRole: null }, {}, null],
  ])("leads %s", async (_name, user, session, target) => {
    answers["/get-session"] = () =>
      Response.json({
        session: { id: "1", ...session },
        user: { id: "1", email: EMAIL, ...user },
      });
    await renderPanel();

    await screen.findByRole("button", { name: login.signOut });
    const links = screen
      .queryAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]);
    expect(links).toEqual(target ? [target] : []);
  });

  it("returns to the form after signing out even if the session cannot be reloaded", async () => {
    let isSignedOut = false;
    answers["/get-session"] = () =>
      isSignedOut
        ? Response.json({}, { status: 500 })
        : Response.json({ session: { id: "1" }, user: { id: "1", email: EMAIL } });
    answers["/sign-out"] = () => {
      isSignedOut = true;
      return Response.json({ success: true });
    };
    await renderPanel();

    const button = await screen.findByRole("button", { name: login.signOut });
    fireEvent.click(button);

    expect(await screen.findByLabelText(login.email)).toBeTruthy();
    expect(button.getAttribute("aria-disabled")).toBe("true");
    await waitFor(() => expect(requestsTo("/get-session").length).toBeGreaterThan(1));
    await settle();
    expect(screen.queryByText(login.signedInTitle)).toBeNull();
  });

  it("says so when signing out fails", async () => {
    answers["/get-session"] = () =>
      Response.json({ session: { id: "1" }, user: { id: "1", email: EMAIL } });
    answers["/sign-out"] = () => Response.json({}, { status: 500 });
    await renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: login.signOut }));

    await waitFor(() => expect(liveText()).toBe(login.signOutFailed));
    expect(
      screen.getByRole("button", { name: login.signOut }).getAttribute("aria-disabled"),
    ).toBeNull();
  });
});
