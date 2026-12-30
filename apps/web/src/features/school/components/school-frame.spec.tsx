// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";

const { school: text, panel, recipients, schoolMembers, schoolProfile, schoolRoles } = messages;
const FIRST = { id: "test-1", name: "სატესტო სკოლა 1", role: "SCHOOL_ADMIN" };
const SECOND = { id: "test-2", name: "სატესტო სკოლა 2", role: "SCHOOL_ACCOUNTANT" };

const router = { replace: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/school" }));

/** What the API knows about the session. */
let state: {
  isSignedIn: boolean;
  activeId: string | null;
  schools: (typeof FIRST)[];
  suspendedId?: string;
};
let isDown: boolean;
let chosen: unknown[];

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input, location.origin);
  return Promise.resolve(answer(url, init));
}

function answer({ pathname, searchParams }: URL, init?: RequestInit): Response {
  if (isDown) return Response.json({ code: "INTERNAL_SERVER_ERROR" }, { status: 500 });
  const { isSignedIn, activeId, schools } = state;
  switch (pathname.replace("/api/auth", "")) {
    case "/get-session":
      return Response.json(
        isSignedIn ? { session: { id: "1", activeOrganizationId: activeId }, user: {} } : null,
      );
    case "/organization/list":
      return Response.json(schools);
    case "/organization/get-active-member-role": {
      const id = searchParams.get("organizationId");
      return Response.json({ role: schools.find((school) => school.id === id)?.role });
    }
    case "/organization/set-active": {
      const { organizationId } = JSON.parse(init?.body as string) as { organizationId: string };
      chosen.push(organizationId);
      const isMember = schools.some(({ id }) => id === organizationId);
      state.activeId = isMember ? organizationId : null;
      return isMember ? Response.json({}) : Response.json({ code: "REFUSED" }, { status: 403 });
    }
    case "/api/v1/school":
      return Response.json({ status: activeId === state.suspendedId ? "SUSPENDED" : "ACTIVE" });
    default:
      throw new Error(`Unexpected request: ${pathname}`);
  }
}

async function renderFrame() {
  // The auth client takes `fetch` when it is created, so every test gets a new one.
  const { SchoolFrame } = await import("./school-frame");
  const { useLeaveSchool } = await import("@/features/school/leave-school");
  function LeaveButton() {
    const leave = useLeaveSchool();
    return <button onClick={() => void leave()}>{"Leave"}</button>;
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <QueryClientProvider client={client}>
        <SchoolFrame>
          <p>{"Page"}</p>
          <LeaveButton />
        </SchoolFrame>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("fetch", fakeFetch);
  router.replace.mockClear();
  router.push.mockClear();
  history.replaceState(null, "", "/school/rounds?status=DRAFT");
  state = { isSignedIn: true, activeId: FIRST.id, schools: [FIRST] };
  isDown = false;
  chosen = [];
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SchoolFrame", () => {
  it("shows the page with the name of the school and the role", async () => {
    await renderFrame();
    expect(screen.getByRole("status").textContent).toBe(text.loading);

    expect(await screen.findByText("Page")).toBeTruthy();

    expect(screen.getByText(FIRST.name)).toBeTruthy();
    expect(screen.getByText(schoolRoles.SCHOOL_ADMIN)).toBeTruthy();
    expect(screen.getByRole("button", { name: panel.signOut })).toBeTruthy();
    expect(screen.queryByRole("button", { name: text.change })).toBeNull();
  });

  it.each([
    ["shows", "SCHOOL_ADMIN", 1],
    ["hides", "SCHOOL_ACCOUNTANT", 0],
  ])(
    "%s the members, the bank details and the settings in the menu of a %s",
    async (_name, role, count) => {
      state.schools = [{ ...FIRST, role }];
      await renderFrame();

      await screen.findByText("Page");

      for (const { title: name } of [schoolMembers, recipients, schoolProfile]) {
        expect(screen.queryAllByRole("link", { name })).toHaveLength(count);
      }
    },
  );

  it("tells the members of a suspended school that they can only read", async () => {
    state = { ...state, schools: [FIRST, SECOND], suspendedId: FIRST.id };
    await renderFrame();

    const note = await screen.findByText(text.suspended);

    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(screen.getByText("Page")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: text.change }));
    fireEvent.click(screen.getByRole("button", { name: SECOND.name }));
    await screen.findByText("Page");
    expect(screen.queryByText(text.suspended)).toBeNull();
  });

  it("sends a visitor whose session has ended to the login page and back", async () => {
    state.isSignedIn = false;
    await renderFrame();

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(
        "/login?callbackURL=%2Fschool%2Frounds%3Fstatus%3DDRAFT",
      ),
    );
    expect(screen.queryByText("Page")).toBeNull();
  });

  it("tells a user without a school how to become a member", async () => {
    state = { isSignedIn: true, activeId: null, schools: [] };
    await renderFrame();

    expect(await screen.findByText(text.notMember)).toBeTruthy();
    expect(screen.queryByText("Page")).toBeNull();
  });

  it.each([
    ["has no active school", null],
    ["names a school that removed the user", "test-removed"],
  ])("asks for the school when the session %s, and keeps the address", async (_name, activeId) => {
    state = { isSignedIn: true, activeId, schools: [FIRST, SECOND] };
    await renderFrame();

    fireEvent.click(await screen.findByRole("button", { name: SECOND.name }));

    expect(await screen.findByText("Page")).toBeTruthy();
    expect(chosen).toEqual([SECOND.id]);
    expect(screen.getByText(schoolRoles.SCHOOL_ACCOUNTANT)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("changes the school from the menu and opens its first page", async () => {
    state.schools = [FIRST, SECOND];
    await renderFrame();

    fireEvent.click(await screen.findByRole("button", { name: text.change }));

    expect(document.activeElement).toBe(screen.getByRole("heading", { name: text.choose }));
    expect(screen.queryByText("Page")).toBeNull();
    const current = screen.getByRole("button", { name: `${FIRST.name}${text.current}` });
    expect(current.getAttribute("aria-current")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: SECOND.name }));

    expect(await screen.findByText("Page")).toBeTruthy();
    expect(router.push).toHaveBeenCalledWith("/school");
    expect(screen.getByRole("status").textContent).toBe(text.active.replace("{name}", SECOND.name));
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });

  it("returns to the page when the same school is chosen", async () => {
    state.schools = [FIRST, SECOND];
    await renderFrame();
    fireEvent.click(await screen.findByRole("button", { name: text.change }));

    fireEvent.click(screen.getByRole("button", { name: `${FIRST.name}${text.current}` }));

    expect(await screen.findByText("Page")).toBeTruthy();
    expect(chosen).toEqual([]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("says so when the chosen school has removed the user meanwhile", async () => {
    state = { isSignedIn: true, activeId: null, schools: [FIRST, SECOND] };
    await renderFrame();
    const button = await screen.findByRole("button", { name: SECOND.name });
    state.schools = [FIRST];

    fireEvent.click(button);

    expect(await screen.findByText(text.changeFailed)).toBeTruthy();
    expect(screen.queryByRole("button", { name: SECOND.name })).toBeNull();
    expect(screen.queryByText("Page")).toBeNull();
  });

  it.each([
    ["says so when it was the only one", [], text.notMember],
    ["asks for another school", [SECOND], SECOND.name],
  ])("closes a school that the user has left and %s", async (_name, schools, shown) => {
    state.schools = [FIRST, ...schools];
    await renderFrame();
    const leave = await screen.findByRole("button", { name: "Leave" });
    state.schools = schools;

    fireEvent.click(leave);

    expect(await screen.findByText(shown)).toBeTruthy();
    expect(screen.queryByText("Page")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("main")));
    expect(router.push).toHaveBeenCalledWith("/school");
  });

  it("offers to try again when the schools cannot be loaded", async () => {
    isDown = true;
    await renderFrame();
    const retry = await screen.findByRole("button", { name: panel.retry });
    expect(screen.getByText(text.loadFailed)).toBeTruthy();
    isDown = false;

    fireEvent.click(retry);

    expect(await screen.findByText("Page")).toBeTruthy();
  });
});
