// @vitest-environment jsdom
import type { SchoolMembersDtoOutput } from "@fesvebi/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { SchoolMembersPanel } from "@/features/school/components/school-members-panel";
import { LeaveSchoolContext } from "@/features/school/leave-school";

const { schoolMembers: text, schoolRoles, errors, panel } = messages;
const API = `${location.origin}/api/v1/school`;
const ADMIN = {
  id: "test-admin",
  name: "",
  email: "admin@example.com",
  role: "SCHOOL_ADMIN",
  isSelf: true,
} as const;
const ACCOUNTANT = {
  id: "test-accountant",
  name: "TEST-NAME",
  email: "accountant@example.com",
  role: "SCHOOL_ACCOUNTANT",
  isSelf: false,
} as const;
const INVITATION = {
  id: "test-invitation",
  email: "invited@example.com",
  role: "SCHOOL_ADMIN",
  // Already the next day in Tbilisi.
  expiresAt: "2027-02-02T21:00:00.000Z",
} as const;

/** What the API has, and the invitations that it received. */
let stored: SchoolMembersDtoOutput;
let invited: unknown[];
const leaveSchool = vi.fn(() => Promise.resolve());

const server = setupServer(
  http.get(`${API}/members`, () => HttpResponse.json(stored)),
  http.delete(`${API}/members/:id`, ({ params }) => {
    stored = { ...stored, members: stored.members.filter(({ id }) => id !== params.id) };
    return new HttpResponse(null, { status: 204 });
  }),
  http.delete(`${API}/invitations/:id`, ({ params }) => {
    stored = { ...stored, invitations: stored.invitations.filter(({ id }) => id !== params.id) };
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${API}/invitations`, async ({ request }) => {
    const body = (await request.json()) as Pick<typeof INVITATION, "email" | "role">;
    invited.push(body);
    const invitation = { ...INVITATION, ...body, id: "test-new" };
    stored = { ...stored, invitations: [...stored.invitations, invitation] };
    return HttpResponse.json(invitation, { status: 201 });
  }),
);

const refuse = (method: "get" | "post" | "delete", path: string, status: number, code: string) =>
  server.use(http[method](`${API}/${path}`, () => HttpResponse.json({ code }, { status })));

// The day of the test data, so its dates need no year. Only the clock is fake, not the timers.
beforeEach(
  () => void vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-02-12T08:00:00.000Z") }),
);

afterEach(() => void vi.useRealTimers());

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  stored = { members: [ADMIN, ACCOUNTANT], invitations: [INVITATION] };
  invited = [];
  leaveSchool.mockClear();
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryClientProvider client={client}>
        <LeaveSchoolContext value={leaveSchool}>
          <SchoolMembersPanel />
        </LeaveSchoolContext>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const table = (name: string) => screen.findByRole("table", { name });
const row = (name: RegExp) => screen.queryByRole("row", { name });
const button = (name: string) => screen.getByRole("button", { name });
const removeButton = (email: string) => button(text.removeOf.replace("{email}", email));
const cancelButton = () => button(text.cancelOf.replace("{email}", INVITATION.email));
const emailField = () => screen.getByLabelText<HTMLInputElement>(text.email);

function invite(email: string, role?: string) {
  fireEvent.change(emailField(), { target: { value: email } });
  if (role) fireEvent.change(screen.getByLabelText(text.role), { target: { value: role } });
  fireEvent.click(button(text.send));
}

async function openRemoval(email: string) {
  await table(text.title);
  const trigger = removeButton(email);
  trigger.focus();
  fireEvent.click(trigger);
  return screen.findByRole("alertdialog", { name: text.removeTitle });
}

describe("SchoolMembersPanel", () => {
  it("shows the members and the invitations", async () => {
    renderPanel();
    expect(screen.getByRole("status").textContent).toBe(text.loading);

    const members = within(await table(text.title)).getAllByRole("rowheader");
    const invitations = within(await table(text.invitations)).getAllByRole("rowheader");

    expect(members.map(({ textContent }) => textContent)).toEqual([
      `${ADMIN.email} (${text.self})`,
      ACCOUNTANT.name + ACCOUNTANT.email,
    ]);
    expect(row(new RegExp(ACCOUNTANT.email))?.textContent).toContain(schoolRoles.SCHOOL_ACCOUNTANT);
    expect(invitations.map(({ textContent }) => textContent)).toEqual([INVITATION.email]);
    expect(row(new RegExp(INVITATION.email))?.textContent).toContain("3 თებერვალი");
  });

  it("offers to load the members again", async () => {
    refuse("get", "members", 500, "INTERNAL_SERVER_ERROR");
    renderPanel();
    const retry = await screen.findByRole("button", { name: panel.retry });
    expect(screen.getByText(text.loadFailed)).toBeTruthy();
    server.resetHandlers();

    fireEvent.click(retry);

    expect(await table(text.title)).toBeTruthy();
  });
});

describe("the invitation form", () => {
  it.each([
    ["an accountant, unless another role is chosen", undefined, "SCHOOL_ACCOUNTANT"],
    ["an admin", "SCHOOL_ADMIN", "SCHOOL_ADMIN"],
  ])("invites %s", async (_name, chosen, role) => {
    const email = "new@example.com";
    renderPanel();
    await table(text.title);

    invite(email, chosen);

    const note = await screen.findByText(text.sent.replace("{email}", email));
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(invited).toEqual([{ email, role }]);
    expect(emailField().value).toBe("");
    await waitFor(() => expect(row(/new@example\.com/)).toBeTruthy());
  });

  it("brings the result into view again when the new row has moved it down", async () => {
    renderPanel();
    await table(text.invitations);
    const region = button(text.send).nextElementSibling as HTMLElement;
    const rowsAtScroll: number[] = [];
    region.getBoundingClientRect = () => new DOMRect(0, window.innerHeight, 0, 80);
    region.scrollIntoView = () => {
      rowsAtScroll.push(screen.queryAllByRole("button", { name: /^გაუქმება/ }).length);
    };
    button(text.send).focus();

    invite("new@example.com");

    await waitFor(() => expect(rowsAtScroll).toEqual([1, 2]));
  });

  it("refuses a wrong address without sending it", async () => {
    renderPanel();
    await table(text.title);

    invite("wrong");

    expect((await screen.findByRole("alert")).textContent).toBe(text.emailInvalid);
    expect(emailField().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(emailField());
    expect(invited).toEqual([]);
  });

  it.each(["SCHOOL_MEMBER_EXISTS", "INVITATION_ALREADY_PENDING"] as const)(
    "points to the address after %s",
    async (code) => {
      refuse("post", "invitations", 409, code);
      renderPanel();
      await table(text.title);

      invite(ACCOUNTANT.email);

      const message = await screen.findByText(errors[code]);
      expect(emailField().getAttribute("aria-describedby")).toBe(message.closest("[id]")?.id);
      expect(emailField().value).toBe(ACCOUNTANT.email);
      await waitFor(() => expect(document.activeElement).toBe(emailField()));
    },
  );

  it("keeps the address after an unknown error", async () => {
    refuse("post", "invitations", 500, "INTERNAL_SERVER_ERROR");
    renderPanel();
    await table(text.title);

    invite("new@example.com");

    expect(await screen.findByText(text.sendFailed)).toBeTruthy();
    expect(emailField().value).toBe("new@example.com");
  });
});

describe("cancelling an invitation", () => {
  it("takes it out of the list and moves the focus to the result", async () => {
    renderPanel();
    await table(text.invitations);

    fireEvent.click(cancelButton());

    const note = await screen.findByText(text.cancelled.replace("{email}", INVITATION.email));
    expect(document.activeElement?.contains(note)).toBe(true);
    expect(screen.getByText(text.noInvitations)).toBeTruthy();
    expect(stored.invitations).toEqual([]);
  });

  it("leaves only the note about the last action", async () => {
    renderPanel();
    await table(text.invitations);
    const cancelled = text.cancelled.replace("{email}", INVITATION.email);
    const sent = text.sent.replace("{email}", INVITATION.email);
    fireEvent.click(cancelButton());
    await screen.findByText(cancelled);

    invite(INVITATION.email);
    await screen.findByText(sent);
    expect(screen.queryByText(cancelled)).toBeNull();

    await table(text.invitations);
    fireEvent.click(cancelButton());
    await screen.findByText(cancelled);
    expect(screen.queryByText(sent)).toBeNull();
  });

  it("takes away the note about an invitation that failed", async () => {
    refuse("post", "invitations", 500, "INTERNAL_SERVER_ERROR");
    renderPanel();
    await table(text.invitations);
    invite("new@example.com");
    await screen.findByText(text.sendFailed);

    fireEvent.click(cancelButton());

    await screen.findByText(text.cancelled.replace("{email}", INVITATION.email));
    expect(screen.queryByText(text.sendFailed)).toBeNull();
  });

  it("loads the list again when the invitation was accepted meanwhile", async () => {
    refuse("delete", "invitations/:id", 409, "INVITATION_ALREADY_ACCEPTED");
    renderPanel();
    await table(text.invitations);
    const { email, role } = INVITATION;
    const joined = { id: "test-joined", name: "", email, role, isSelf: false };
    stored = { members: [...stored.members, joined], invitations: [] };

    fireEvent.click(cancelButton());

    expect(await screen.findByText(errors.INVITATION_ALREADY_ACCEPTED)).toBeTruthy();
    expect(await screen.findByText(text.noInvitations)).toBeTruthy();
    expect(removeButton(email)).toBeTruthy();
  });
});

describe("removing a member", () => {
  it("asks first and changes nothing when the dialog is closed", async () => {
    renderPanel();
    const dialog = await openRemoval(ACCOUNTANT.email);
    expect(dialog.textContent).toContain(text.removeText.replace("{email}", ACCOUNTANT.email));
    // The harmless button has the focus.
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: panel.back }));

    fireEvent.keyDown(dialog, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(removeButton(ACCOUNTANT.email)));
    expect(stored.members).toHaveLength(2);
  });

  it("takes the member out of the list and moves the focus to the result", async () => {
    renderPanel();
    const dialog = await openRemoval(ACCOUNTANT.email);

    fireEvent.click(within(dialog).getByRole("button", { name: text.remove }));

    const note = await screen.findByText(text.removed.replace("{email}", ACCOUNTANT.email));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    // The dialog gives the focus back a moment after it closes.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement?.contains(note)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
    expect(row(new RegExp(ACCOUNTANT.email))).toBeNull();
    expect(leaveSchool).not.toHaveBeenCalled();
  });

  it("explains in the dialog why the last admin stays", async () => {
    refuse("delete", "members/:id", 409, "LAST_SCHOOL_ADMIN");
    renderPanel();
    const dialog = await openRemoval(ADMIN.email);
    expect(dialog.textContent).toContain(text.leaveText);

    fireEvent.click(within(dialog).getByRole("button", { name: text.remove }));

    await waitFor(() =>
      expect(within(dialog).getByRole("alert").textContent).toBe(errors.LAST_SCHOOL_ADMIN),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: panel.back }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(leaveSchool).not.toHaveBeenCalled();
  });

  it("closes the school for an admin who removes themselves", async () => {
    renderPanel();
    const dialog = await openRemoval(ADMIN.email);

    fireEvent.click(within(dialog).getByRole("button", { name: text.remove }));

    await waitFor(() => expect(leaveSchool).toHaveBeenCalledTimes(1));
    expect(stored.members).toEqual([ACCOUNTANT]);
  });
});
