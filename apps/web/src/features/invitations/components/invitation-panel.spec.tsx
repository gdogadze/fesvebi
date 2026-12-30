// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { sessionStoreClosed } from "@/features/auth/session-store-closed";

const { invitation: text, errors, panel, schoolRoles } = messages;
const TOKEN = "test-token";
const EMAIL = "invited@example.com";
const LOGIN_PAGE = `/login?callbackURL=%2Finvite%2F${TOKEN}`;

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

type Answer = () => Response | Promise<Response>;
/** Answers of the API by path; everything else answers `null`, like a missing session. */
let answers: Record<string, Answer>;
let requests: { path: string; body: unknown }[];

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const { pathname, search } = new URL(
    input instanceof Request ? input.url : input,
    location.origin,
  );
  const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
  requests.push({ path: pathname + search, body });
  return Promise.resolve(answers[pathname]?.() ?? Response.json(null));
}

const INVITATION = "/api/v1/invitation";
const ACCEPT = "/api/auth/organization/accept-invitation";
const SIGN_OUT = "/api/auth/sign-out";

const problem = (status: number, code: string) => () => Response.json({ code }, { status });

function signIn() {
  answers["/api/auth/get-session"] = () =>
    Response.json({ session: { id: "1" }, user: { id: "1", email: EMAIL } });
}

async function renderPanel() {
  // The auth client keeps the session and `fetch` in module state, so every test gets a new one.
  const { InvitationPanel } = await import("./invitation-panel");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <QueryClientProvider client={client}>
        <InvitationPanel token={TOKEN} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const liveText = () => document.querySelector("[aria-live=polite]")?.textContent;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("fetch", fakeFetch);
  router.replace.mockClear();
  answers = {
    [INVITATION]: () => Response.json({ schoolName: "სატესტო სკოლა", role: "SCHOOL_ACCOUNTANT" }),
  };
  requests = [];
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

afterAll(sessionStoreClosed);

describe("InvitationPanel", () => {
  it("sends a visitor without a session to the login page and back", async () => {
    await renderPanel();

    const link = await screen.findByRole("link", { name: text.signIn });

    expect(link.getAttribute("href")).toBe(LOGIN_PAGE);
    expect(liveText()).toContain(text.signInIntro);
    expect(requests.some(({ path }) => path.startsWith(INVITATION))).toBe(false);
  });

  it("shows the school and the role, and opens the panel once accepted", async () => {
    signIn();
    answers[ACCEPT] = () => Response.json({ invitation: {}, member: {} });
    await renderPanel();

    const button = await screen.findByRole("button", { name: text.accept });
    expect(liveText()).toContain("სატესტო სკოლა");
    expect(liveText()).toContain(schoolRoles.SCHOOL_ACCOUNTANT);
    expect(liveText()).toContain(EMAIL);
    button.focus();
    fireEvent.click(button);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/school"));
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(requests.filter(({ path }) => path === ACCEPT)).toEqual([
      { path: ACCEPT, body: { invitationId: TOKEN } },
    ]);
  });

  it.each([
    ["unknown or cancelled", 404, "INVITATION_NOT_FOUND"],
    ["expired", 410, "INVITATION_EXPIRED"],
    ["accepted", 409, "INVITATION_ALREADY_ACCEPTED"],
    ["for a member of the school", 409, "SCHOOL_MEMBER_EXISTS"],
    ["someone else's", 403, "INVITATION_EMAIL_MISMATCH"],
  ] as const)("explains an invitation that is %s", async (_name, status, code) => {
    signIn();
    answers[INVITATION] = problem(status, code);
    await renderPanel();

    await waitFor(() => expect(liveText()).toContain(errors[code]));

    expect(screen.queryByRole("button", { name: text.accept })).toBeNull();
  });

  it.each([
    ["an accepted invitation", "INVITATION_ALREADY_ACCEPTED"],
    ["an invitation that a member does not need", "SCHOOL_MEMBER_EXISTS"],
  ])("leads from %s to the panel", async (_name, code) => {
    signIn();
    answers[INVITATION] = problem(409, code);
    await renderPanel();

    const link = await screen.findByRole("link", { name: text.openPanel });

    expect(link.getAttribute("href")).toBe("/school");
  });

  it("offers to sign in with the invited address instead of another one", async () => {
    signIn();
    answers[INVITATION] = problem(403, "INVITATION_EMAIL_MISMATCH");
    answers[SIGN_OUT] = () => Response.json({ success: true });
    await renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: text.changeAccount }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(LOGIN_PAGE));
    expect(requests.some(({ path }) => path === SIGN_OUT)).toBe(true);
  });

  it("explains an invitation that expired while the page was open", async () => {
    signIn();
    answers[ACCEPT] = problem(400, "INVITATION_NOT_FOUND");
    await renderPanel();
    const button = await screen.findByRole("button", { name: text.accept });
    answers[INVITATION] = problem(410, "INVITATION_EXPIRED");

    fireEvent.click(button);

    await waitFor(() => expect(liveText()).toBe(errors.INVITATION_EXPIRED));
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("offers to try again when accepting fails", async () => {
    signIn();
    answers[ACCEPT] = () => Promise.reject(new TypeError("fetch failed"));
    await renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: text.accept }));

    await waitFor(() => expect(liveText()).toContain(text.acceptFailed));
    expect(
      screen.getByRole("button", { name: text.accept }).getAttribute("aria-disabled"),
    ).toBeNull();
  });

  it("offers to try again when the invitation cannot be loaded", async () => {
    signIn();
    const invitation = answers[INVITATION] as Answer;
    answers[INVITATION] = problem(500, "INTERNAL_SERVER_ERROR");
    await renderPanel();
    const retry = await screen.findByRole("button", { name: panel.retry });
    expect(liveText()).toContain(text.loadFailed);
    answers[INVITATION] = invitation;

    fireEvent.click(retry);

    expect(await screen.findByRole("button", { name: text.accept })).toBeTruthy();
  });
});
