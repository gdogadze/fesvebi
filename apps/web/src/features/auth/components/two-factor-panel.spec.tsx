// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { sessionStoreClosed } from "@/features/auth/session-store-closed";

const { twoFactor, errors, panel } = messages;
const TOTP_URI = "otpauth://totp/Fesvebi:operator%40example.com?secret=TESTKEY234&issuer=Fesvebi";
const BACKUP_CODES = ["aaaaa-11111", "bbbbb-22222"];

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

interface SessionState {
  platformRole?: string | null;
  twoFactorEnabled?: boolean;
  twoFactorVerified?: boolean;
}

let session: SessionState | null;
/** Answers of the API by path; the session comes from `session`. */
let answers: Record<string, () => Response | Promise<Response>>;
const requests: { path: string; body: unknown }[] = [];

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input, location.origin);
  const path = url.pathname.replace("/api/auth", "");
  requests.push({ path, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
  return Promise.resolve(answers[path]?.() ?? Response.json(null));
}

const sentTo = (path: string) =>
  requests.filter((request) => request.path === path).map(({ body }) => body);

function currentSession() {
  if (!session) return Response.json(null);
  const { twoFactorVerified = false, ...user } = session;
  return Response.json({
    session: { id: "1", twoFactorVerified },
    user: { id: "1", platformRole: "OPERATOR", twoFactorEnabled: false, ...user },
  });
}

async function renderPanel() {
  // The auth client keeps the session in module state, so every test gets a new one.
  const { TwoFactorPanel } = await import("./two-factor-panel");
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <TwoFactorPanel callbackPath="/operator/applications" />
    </NextIntlClientProvider>,
  );
}

async function submitCode(label: string, code: string) {
  fireEvent.change(await screen.findByLabelText(label), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: twoFactor.confirm }));
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("fetch", fakeFetch);
  router.replace.mockClear();
  session = {};
  answers = {
    "/get-session": currentSession,
    "/two-factor/enable": () =>
      Response.json({ method: "totp", totpURI: TOTP_URI, backupCodes: BACKUP_CODES }),
    "/two-factor/verify-totp": () => Response.json({ token: "t", user: {} }),
    "/two-factor/verify-backup-code": () => Response.json({ token: "t", user: {} }),
  };
  requests.length = 0;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

afterAll(sessionStoreClosed);

describe("an operator without 2FA", () => {
  it("scans the code, sees the key and the backup codes, and confirms with a code", async () => {
    await renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: twoFactor.start }));

    expect(await screen.findByRole("img", { name: twoFactor.qrTitle })).toBeTruthy();
    expect(screen.getByText("TESTKEY234")).toBeTruthy();
    for (const code of BACKUP_CODES) expect(screen.getByText(code)).toBeTruthy();
    expect(document.activeElement?.tagName).toBe("OL");
    expect(router.replace).not.toHaveBeenCalled();

    await submitCode(twoFactor.totpLabel, "012 345");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/operator/applications"));
    expect(sentTo("/two-factor/verify-totp")).toEqual([{ code: "012345" }]);
  });

  it("enters the password first when the account has one", async () => {
    const codes = answers["/two-factor/enable"] as () => Response;
    answers["/two-factor/enable"] = () =>
      Response.json({ code: "INVALID_PASSWORD" }, { status: 400 });
    await renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: twoFactor.start }));

    const field = await screen.findByLabelText(twoFactor.password);
    expect(document.activeElement).toBe(field);
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(field, { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: twoFactor.start }));
    expect((await screen.findByRole("alert")).textContent).toBe(twoFactor.passwordWrong);

    answers["/two-factor/enable"] = codes;
    fireEvent.change(field, { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: twoFactor.start }));

    expect(await screen.findByRole("img", { name: twoFactor.qrTitle })).toBeTruthy();
    expect(sentTo("/two-factor/enable")).toEqual([
      {},
      { password: "wrong" },
      { password: "test-password" },
    ]);
  });

  it("can try again when the setup does not start", async () => {
    answers["/two-factor/enable"] = () => Response.json({}, { status: 500 });
    await renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: twoFactor.start }));

    expect(await screen.findByText(twoFactor.startFailed)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: twoFactor.start }).getAttribute("aria-disabled"),
    ).toBeNull();
  });
});

describe("an operator with 2FA", () => {
  beforeEach(() => {
    session = { twoFactorEnabled: true };
  });

  it("enters a code from the app and goes on to the requested page", async () => {
    await renderPanel();

    await submitCode(twoFactor.totpLabel, "012345");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/operator/applications"));
    expect(sentTo("/two-factor/enable")).toEqual([]);
  });

  it("can use a backup code instead", async () => {
    await renderPanel();

    const code = await screen.findByLabelText(twoFactor.totpLabel);
    expect(code.getAttribute("autocomplete")).toBe("one-time-code");
    fireEvent.click(await screen.findByRole("button", { name: twoFactor.useBackup }));
    const backupCode = screen.getByLabelText(twoFactor.backupLabel);
    expect(backupCode.getAttribute("autocomplete")).toBe("off");
    await submitCode(twoFactor.backupLabel, " aB3dE-5fGh1 ");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/operator/applications"));
    expect(sentTo("/two-factor/verify-backup-code")).toEqual([{ code: "aB3dE-5fGh1" }]);
  });

  it("ties the error of a malformed code to the field and sends nothing", async () => {
    await renderPanel();

    await submitCode(twoFactor.totpLabel, "123");

    const error = await screen.findByRole("alert");
    expect(error.textContent).toBe(twoFactor.totpInvalid);
    const field = screen.getByLabelText(twoFactor.totpLabel);
    expect(field.getAttribute("aria-describedby")).toBe(error.id);
    expect(document.activeElement).toBe(field);
    expect(sentTo("/two-factor/verify-totp")).toEqual([]);
  });

  it.each([
    ["a wrong code", 401, "INVALID_CODE", errors.INVALID_CODE],
    ["too many codes", 429, "ACCOUNT_TEMPORARILY_LOCKED", errors.ACCOUNT_TEMPORARILY_LOCKED],
    ["an ended session", 401, "INVALID_TWO_FACTOR_COOKIE", errors.UNAUTHORIZED],
    [
      "too many codes after a password",
      400,
      "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE",
      errors.TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE,
    ],
    ["an unknown error", 500, "SOMETHING_NEW", twoFactor.failed],
  ])("explains %s and stays on the page", async (_name, status, code, text) => {
    answers["/two-factor/verify-totp"] = () => Response.json({ code }, { status });
    await renderPanel();

    await submitCode(twoFactor.totpLabel, "012345");

    expect((await screen.findByRole("alert")).textContent).toBe(text);
    expect(router.replace).not.toHaveBeenCalled();
  });
});

it("goes on at once when the session has already passed 2FA", async () => {
  session = { twoFactorEnabled: true, twoFactorVerified: true };
  await renderPanel();

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/operator/applications"));
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("sends a visitor without a session to the login page and back", async () => {
  session = null;
  await renderPanel();

  await waitFor(() => expect(router.replace).toHaveBeenCalled());
  const login = new URL(String(router.replace.mock.calls[0]?.[0]), location.origin);
  expect(login.pathname).toBe("/login");
  expect(login.searchParams.get("callbackURL")).toBe(
    "/operator/two-factor?callbackURL=%2Foperator%2Fapplications",
  );
});

it("offers 2FA only to operators", async () => {
  session = { platformRole: null };
  await renderPanel();

  expect(await screen.findByText(errors.FORBIDDEN)).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});

it("can load the session again after a failure", async () => {
  answers["/get-session"] = () => Response.json({}, { status: 500 });
  await renderPanel();
  const retry = await screen.findByRole("button", { name: panel.retry });
  expect(screen.getByRole("alert").textContent).toContain(twoFactor.loadFailed);

  answers["/get-session"] = currentSession;
  fireEvent.click(retry);

  expect(await screen.findByRole("button", { name: twoFactor.start })).toBeTruthy();
});
