// @vitest-environment jsdom
import type { OperatorSchoolDetailDtoOutput } from "@fesvebi/api-client";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { QueryProvider } from "@/features/auth/components/query-provider";
import { OperatorSchoolPanel } from "./operator-school-panel";

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const { operatorSchools: text, recipients, schoolMembers, municipality, errors, panel } = messages;
const API = `${location.origin}/api/v1`;
const MUNICIPALITIES = [
  { id: "test-1", nameKa: "სატესტო მუნიციპალიტეტი 1" },
  { id: "test-2", nameKa: "სატესტო მუნიციპალიტეტი 2" },
] as const;
const MEMBER = {
  id: "test-member",
  name: "",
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

const RECIPIENT = {
  id: "test-recipient",
  type: "PARTNER",
  legalName: "სატესტო პარტნიორი",
  identificationCode: "000000001",
  accountHolder: "სატესტო მფლობელი",
  // Made up: no bank has the code XX.
  iban: "GE57XX0000000000001234",
  bankName: "სატესტო ბანკი",
  treasuryCode: null,
  paymentPurposeTemplate: "შემოწირულობა {code}",
  revision: 3,
  verifiedAt: null,
} as const;
const VERIFIED_AT = "2027-01-10T10:00:00.000Z";

type School = OperatorSchoolDetailDtoOutput;
let schools: School[];
/** The changes that reached the API. */
let sent: { path: string; body: unknown }[];

/** Changes a school as the API would, and answers with it. */
function change(id: unknown, changes: Partial<School>) {
  schools = schools.map((school) => (school.id === id ? { ...school, ...changes } : school));
  return HttpResponse.json(schools.find((school) => school.id === id));
}

const server = setupServer(
  http.get(`${API}/municipalities`, () => HttpResponse.json(MUNICIPALITIES)),
  http.get(`${API}/operator/schools`, ({ request }) => {
    const status = new URL(request.url).searchParams.get("status");
    return HttpResponse.json({
      items: schools
        .filter((school) => school.status === status)
        .map(({ recipients: details, ...school }) => ({
          ...school,
          hasUnverifiedRecipient: details.some(({ verifiedAt }) => !verifiedAt),
        })),
      nextCursor: null,
    });
  }),
  http.get(`${API}/operator/schools/:id`, ({ params }) => change(params.id, {})),
  http.patch(`${API}/operator/schools/:id`, async ({ params, request }) => {
    const { municipalityId, ...texts } = (await request.json()) as Record<string, string>;
    sent.push({ path: "", body: { municipalityId, ...texts } });
    const found = MUNICIPALITIES.find(({ id }) => id === municipalityId);
    return change(params.id, { ...texts, ...(found && { municipality: found }) });
  }),
  http.post(`${API}/operator/schools/:id/suspend`, ({ params }) => {
    sent.push({ path: "suspend", body: null });
    return change(params.id, { status: "SUSPENDED" });
  }),
  http.post(`${API}/operator/schools/:id/reactivate`, ({ params }) => {
    sent.push({ path: "reactivate", body: null });
    return change(params.id, { status: "ACTIVE" });
  }),
  http.post(`${API}/operator/schools/:id/invitations`, async ({ params, request }) => {
    const body = (await request.json()) as { email: string };
    sent.push({ path: "invitations", body });
    const invitation = { ...INVITATION, ...body, id: "test-new" };
    change(params.id, { invitations: [INVITATION, invitation] });
    return HttpResponse.json(invitation, { status: 201 });
  }),
  http.delete(`${API}/operator/schools/:id/invitations/:invitationId`, ({ params }) => {
    change(params.id, { invitations: [] });
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${API}/operator/recipients/:id/verify`, async ({ request }) => {
    sent.push({ path: "verify", body: await request.json() });
    const verified = { ...RECIPIENT, verifiedAt: VERIFIED_AT };
    change("test-1", { recipients: [verified] });
    return HttpResponse.json(verified);
  }),
);

const refuse = (method: "patch" | "post" | "delete", path: string, status: number, code: string) =>
  server.use(
    http[method](`${API}/operator/schools/:id${path}`, () =>
      HttpResponse.json({ code }, { status }),
    ),
  );

// The day of the test data, so its dates need no year. Only the clock is fake, not the timers.
beforeEach(
  () => void vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-02-12T08:00:00.000Z") }),
);

afterEach(() => void vi.useRealTimers());

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  schools = [1, 2].map((number) => ({
    id: `test-${number}`,
    status: "ACTIVE",
    name: `სატესტო სკოლა ${number}`,
    municipality: MUNICIPALITIES[1],
    // Already the 10th in Tbilisi.
    createdAt: "2027-01-09T21:00:00.000Z",
    slug: `satesto-skola-${number}`,
    registryCode: "000000000",
    members: [MEMBER],
    invitations: [INVITATION],
    recipients: [],
  }));
  sent = [];
  router.replace.mockClear();
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderPanel() {
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryProvider>
        <OperatorSchoolPanel />
      </QueryProvider>
    </NextIntlClientProvider>,
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const listed = () =>
  within(screen.getByRole("list", { name: text.title }))
    .getAllByRole("button")
    .map(({ textContent }) => textContent);
const people = (label: string) =>
  within(screen.getByRole("list", { name: label }))
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);

async function open(number: number) {
  fireEvent.click(
    await screen.findByRole("button", { name: new RegExp(`^სატესტო სკოლა ${number}`) }),
  );
  return screen.findByRole("heading", { name: `სატესტო სკოლა ${number}` });
}

describe("the list", () => {
  it("filters by status and closes the open school", async () => {
    change("test-2", { status: "SUSPENDED" });
    renderPanel();
    await open(1);
    expect(listed()).toEqual(["სატესტო სკოლა 1სატესტო მუნიციპალიტეტი 2, 10 იანვარი"]);

    fireEvent.click(button(text.statuses.SUSPENDED));

    await waitFor(() => expect(listed()).toHaveLength(1));
    expect(listed()[0]).toContain("სატესტო სკოლა 2");
    expect(button(text.statuses.SUSPENDED).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("heading")).toBeNull();
  });
});

describe("an open school", () => {
  it("shows its data, its members and the invitations, and takes the focus", async () => {
    renderPanel();

    const heading = await open(1);

    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("satesto-skola-1")).toBeTruthy();
    expect(field(text.name).value).toBe("სატესტო სკოლა 1");
    expect(field(text.registryCode).value).toBe("000000000");
    await waitFor(() => expect(field(municipality.label).value).toBe("test-2"));
    expect(people(text.members)).toEqual(["accountant@example.comბუღალტერი"]);
    expect(people(schoolMembers.invitations)[0]).toContain("3 თებერვალი");
  });

  it("says when the school has no members and no invitations", async () => {
    change("test-1", { members: [], invitations: [] });
    renderPanel();
    await open(1);

    expect(screen.getByText(text.noMembers)).toBeTruthy();
    expect(screen.getByText(schoolMembers.noInvitations)).toBeTruthy();
  });
});

describe("correcting the data", () => {
  it("saves it and shows the new name in the list too", async () => {
    renderPanel();
    await open(1);
    await screen.findByRole("option", { name: MUNICIPALITIES[0].nameKa });
    type(text.name, " გასწორებული სკოლა ");
    type(text.registryCode, "123456789");
    type(municipality.label, "test-1");

    fireEvent.click(button(text.save));

    const note = await screen.findByText(text.saved);
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(sent).toEqual([
      {
        path: "",
        body: {
          name: "გასწორებული სკოლა",
          registryCode: "123456789",
          municipalityId: "test-1",
        },
      },
    ]);
    expect(screen.getByRole("heading", { name: "გასწორებული სკოლა" })).toBeTruthy();
    expect(field(municipality.label).value).toBe("test-1");
    await waitFor(() => expect(listed()[0]).toContain("გასწორებული სკოლა"));
  });

  it("does not send wrong values", async () => {
    renderPanel();
    await open(1);
    type(text.name, " ");
    type(text.registryCode, "123");

    fireEvent.click(button(text.save));

    expect(await screen.findByText(text.invalid.name)).toBeTruthy();
    expect(screen.getByText(text.invalid.registryCode)).toBeTruthy();
    expect(document.activeElement).toBe(field(text.name));
    expect(sent).toEqual([]);
  });

  it("points to the code when another school has it", async () => {
    refuse("patch", "", 409, "SCHOOL_ALREADY_EXISTS");
    renderPanel();
    await open(1);
    type(text.registryCode, "123456789");

    fireEvent.click(button(text.save));

    const message = await screen.findByText(errors.SCHOOL_ALREADY_EXISTS);
    const code = field(text.registryCode);
    expect(code.getAttribute("aria-describedby")).toBe(message.closest("[id]")?.id);
    await waitFor(() => expect(document.activeElement).toBe(code));
    expect(code.value).toBe("123456789");
  });

  it("asks for 2FA when the session needs it again", async () => {
    refuse("patch", "", 403, "TWO_FACTOR_REQUIRED");
    renderPanel();
    await open(1);

    fireEvent.click(button(text.save));

    await waitFor(() => expect(router.replace).toHaveBeenCalledOnce());
  });
});

describe("the bank details", () => {
  const { verification } = text;
  const details = () => screen.getByRole("list", { name: text.recipients }).textContent;

  async function askToVerify() {
    const name = verification.actionOf.replace("{name}", RECIPIENT.legalName);
    fireEvent.click(button(name));
    const dialog = await screen.findByRole("alertdialog", { name: verification.title });
    return {
      dialog,
      confirm: () =>
        fireEvent.click(within(dialog).getByRole("button", { name: verification.action })),
    };
  }

  it("say when there are none, and then nothing waits in the list", async () => {
    renderPanel();
    await open(1);

    expect(screen.getByText(text.noRecipients)).toBeTruthy();
    expect(screen.queryByText(text.unverifiedRecipient)).toBeNull();
  });

  it("show in full and are verified after a question", async () => {
    change("test-1", { recipients: [RECIPIENT] });
    renderPanel();
    await open(1);
    expect(listed()[0]).toContain(text.unverifiedRecipient);
    expect(listed()[1]).not.toContain(text.unverifiedRecipient);
    expect(details()).toContain("GE57 XX00 0000 0000 0012 34");
    expect(details()).toContain(RECIPIENT.paymentPurposeTemplate);
    expect(screen.getByText(recipients.unverified).className).not.toContain("confirmed");

    const { dialog, confirm } = await askToVerify();
    expect(dialog.textContent).toContain("GE57 XX00 0000 0000 0012 34");
    expect(sent).toEqual([]);
    confirm();

    const note = await screen.findByText(verification.done.replace("{name}", RECIPIENT.legalName));
    expect(sent).toEqual([{ path: "verify", body: { revision: RECIPIENT.revision } }]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText(recipients.verified).className).toContain("text-confirmed");
    expect(screen.queryByText(recipients.unverified)).toBeNull();
    // The dialog gives the focus back a moment after it closes.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement?.contains(note)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
    await waitFor(() => expect(listed()[0]).not.toContain(text.unverifiedRecipient));
  });

  it("show again, unverified, when the school has changed them meanwhile", async () => {
    server.use(
      http.post(`${API}/operator/recipients/:id/verify`, () =>
        HttpResponse.json({ code: "RECIPIENT_CHANGED" }, { status: 409 }),
      ),
    );
    change("test-1", { recipients: [RECIPIENT] });
    renderPanel();
    await open(1);
    const { confirm } = await askToVerify();
    change("test-1", {
      recipients: [{ ...RECIPIENT, iban: "GE58XX0000000000005678", revision: 4 }],
    });

    confirm();

    expect(await screen.findByText(errors.RECIPIENT_CHANGED)).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(details()).toContain("GE58 XX00 0000 0000 0056 78");
    expect(screen.getByText(recipients.unverified)).toBeTruthy();
  });

  it.each([
    ["with the question open", true],
    ["with the question closed", false],
  ])("warn when they change under the operator, %s", async (_name, isAsking) => {
    change("test-1", { recipients: [RECIPIENT] });
    renderPanel();
    await open(1);
    if (isAsking) await askToVerify();
    else field(text.name).focus();
    change("test-1", { recipients: [{ ...RECIPIENT, bankName: "სხვა ბანკი", revision: 4 }] });

    fireEvent(window, new Event("visibilitychange"));

    const note = await screen.findByText(errors.RECIPIENT_CHANGED);
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(details()).toContain("სხვა ბანკი");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    // Only a focus that was lost with the dialog moves.
    if (isAsking) expect(document.activeElement?.contains(note)).toBe(true);
    else expect(document.activeElement).toBe(field(text.name));
  });

  it("replace the note about the verification when they change after it", async () => {
    change("test-1", { recipients: [RECIPIENT] });
    renderPanel();
    await open(1);
    (await askToVerify()).confirm();
    const done = verification.done.replace("{name}", RECIPIENT.legalName);
    await screen.findByText(done);
    change("test-1", { recipients: [{ ...RECIPIENT, revision: 4 }] });

    fireEvent(window, new Event("visibilitychange"));

    expect(await screen.findByText(errors.RECIPIENT_CHANGED)).toBeTruthy();
    expect(screen.queryByText(done)).toBeNull();
  });

  it("stay unverified when the request fails, and the dialog says so", async () => {
    server.use(
      http.post(`${API}/operator/recipients/:id/verify`, () =>
        HttpResponse.json({ code: "INTERNAL_SERVER_ERROR" }, { status: 500 }),
      ),
    );
    change("test-1", { recipients: [RECIPIENT] });
    renderPanel();
    await open(1);
    const { dialog, confirm } = await askToVerify();

    confirm();

    await waitFor(() =>
      expect(within(dialog).getByRole("alert").textContent).toBe(verification.failed),
    );
    expect(screen.getByText(recipients.unverified)).toBeTruthy();
  });
});

describe("invitations", () => {
  it("are sent only to admins", async () => {
    renderPanel();
    await open(1);
    expect(screen.queryByLabelText(schoolMembers.role)).toBeNull();
    type(schoolMembers.email, "new@example.com");

    fireEvent.click(button(schoolMembers.send));

    await screen.findByText(schoolMembers.sent.replace("{email}", "new@example.com"));
    expect(sent).toEqual([{ path: "invitations", body: { email: "new@example.com" } }]);
    await waitFor(() => expect(people(schoolMembers.invitations)).toHaveLength(2));
  });

  it("can be cancelled, and the focus moves to the result", async () => {
    renderPanel();
    await open(1);

    fireEvent.click(button(schoolMembers.cancelOf.replace("{email}", INVITATION.email)));

    const note = await screen.findByText(
      schoolMembers.cancelled.replace("{email}", INVITATION.email),
    );
    await waitFor(() => expect(document.activeElement?.contains(note)).toBe(true));
    expect(document.activeElement).not.toBe(document.body);
    expect(screen.getByText(schoolMembers.noInvitations)).toBeTruthy();
  });

  it("have no note about the last one when the next is sent, and the other way round", async () => {
    renderPanel();
    await open(1);
    const cancelled = schoolMembers.cancelled.replace("{email}", INVITATION.email);
    const sentNote = schoolMembers.sent.replace("{email}", INVITATION.email);
    const cancel = () => button(schoolMembers.cancelOf.replace("{email}", INVITATION.email));
    fireEvent.click(cancel());
    await screen.findByText(cancelled);

    type(schoolMembers.email, INVITATION.email);
    fireEvent.click(button(schoolMembers.send));
    await screen.findByText(sentNote);
    expect(screen.queryByText(cancelled)).toBeNull();

    await waitFor(() => expect(people(schoolMembers.invitations)).toHaveLength(2));
    change("test-1", { invitations: [INVITATION] });
    fireEvent(window, new Event("visibilitychange"));
    await waitFor(() => expect(people(schoolMembers.invitations)).toHaveLength(1));
    fireEvent.click(cancel());
    await screen.findByText(cancelled);
    expect(screen.queryByText(sentNote)).toBeNull();
  });

  it("have no note about a failed one after another action", async () => {
    refuse("post", "/invitations", 500, "INTERNAL_SERVER_ERROR");
    renderPanel();
    await open(1);
    type(schoolMembers.email, "new@example.com");
    fireEvent.click(button(schoolMembers.send));
    await screen.findByText(schoolMembers.sendFailed);

    fireEvent.click(button(schoolMembers.cancelOf.replace("{email}", INVITATION.email)));

    await screen.findByText(schoolMembers.cancelled.replace("{email}", INVITATION.email));
    expect(screen.queryByText(schoolMembers.sendFailed)).toBeNull();
  });

  it("load again when one was accepted meanwhile", async () => {
    refuse("delete", "/invitations/:invitationId", 409, "INVITATION_ALREADY_ACCEPTED");
    renderPanel();
    await open(1);
    change("test-1", { invitations: [] });

    fireEvent.click(button(schoolMembers.cancelOf.replace("{email}", INVITATION.email)));

    expect(await screen.findByText(errors.INVITATION_ALREADY_ACCEPTED)).toBeTruthy();
    expect(screen.getByText(schoolMembers.noInvitations)).toBeTruthy();
  });
});

describe("the status", () => {
  async function ask(action: string, title: string) {
    const trigger = button(action);
    trigger.focus();
    fireEvent.click(trigger);
    return screen.findByRole("alertdialog", { name: title });
  }

  it("changes only after a question, which the keyboard can close", async () => {
    renderPanel();
    await open(1);
    const dialog = await ask(text.suspension.action, text.suspension.title);
    expect(dialog.textContent).toContain("„სატესტო სკოლა 1“");
    // The harmless button has the focus.
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: panel.back }));

    fireEvent.keyDown(dialog, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(button(text.suspension.action)));
    expect(sent).toEqual([]);
  });

  it("can be suspended and active again", async () => {
    renderPanel();
    const heading = await open(1);

    for (const [change, status] of [
      ["suspension", "SUSPENDED"],
      ["reactivation", "ACTIVE"],
    ] as const) {
      const { action, title } = text[change];
      const dialog = await ask(action, title);
      fireEvent.click(within(dialog).getByRole("button", { name: action }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      const shown = screen.getByText(text.statuses[status], { selector: "dd *" });
      expect(shown.getAttribute("aria-live")).toBe("polite");
      // The dialog gives the focus back a moment after it closes.
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(document.activeElement).toBe(heading);
    }
    expect(sent.map(({ path }) => path)).toEqual(["suspend", "reactivate"]);
  });

  it("takes a suspended school out of the list of the active ones", async () => {
    renderPanel();
    await open(1);
    const dialog = await ask(text.suspension.action, text.suspension.title);

    fireEvent.click(within(dialog).getByRole("button", { name: text.suspension.action }));

    await waitFor(() => expect(listed()).toHaveLength(1));
    expect(listed()[0]).toContain("სატესტო სკოლა 2");
  });

  it("stays when the change fails, and the dialog says so", async () => {
    refuse("post", "/suspend", 500, "INTERNAL_SERVER_ERROR");
    renderPanel();
    await open(1);
    const dialog = await ask(text.suspension.action, text.suspension.title);
    const confirm = within(dialog).getByRole("button", { name: text.suspension.action });
    confirm.focus();

    fireEvent.click(confirm);

    await waitFor(() =>
      expect(within(dialog).getByRole("alert").textContent).toBe(text.suspension.failed),
    );
    expect(document.activeElement).toBe(confirm);
    expect(schools[0]?.status).toBe("ACTIVE");
  });
});
