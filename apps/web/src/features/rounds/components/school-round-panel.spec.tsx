// @vitest-environment jsdom
import type { SchoolRoundDto } from "@fesvebi/api-client";
import type { SchoolRole } from "@fesvebi/shared/auth";
import { type RoundStatus, roundStatusSchema } from "@fesvebi/shared/rounds/status";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SchoolRoleContext } from "@/features/school/school-role";
import messages from "../../../../messages/ka.json";
import { SchoolRoundPanel } from "./school-round-panel";

const { rounds: text, schoolPledges, errors, panel } = messages;
const { transitions, conditions } = text;
const API = `${location.origin}/api/v1/school`;
const PROGRAM = { id: "test-program", slug: "test", title: "სატესტო პროგრამა", description: "ა" };
const ROUND: SchoolRoundDto = {
  id: "test-round",
  number: 2,
  status: "DRAFT",
  statusBeforeSuspend: null,
  statusReason: null,
  reviewNote: null,
  goalTetri: null,
  minScholarshipNetTetri: null,
  selectionCriteria: null,
  eligibleGroup: null,
  allocationRule: null,
  taxNote: null,
  refundPolicy: null,
  feePolicy: null,
  fundraisingStartsAt: null,
  fundraisingEndsAt: null,
  disbursementDeadline: null,
  carryoverDeadline: null,
  recipientId: null,
  disburserId: null,
  previousRoundId: null,
};

let round: SchoolRoundDto;
let sent: unknown[];

const server = setupServer(
  http.get(`${API}/programs`, () => HttpResponse.json([PROGRAM])),
  http.get(`${API}/rounds`, () => HttpResponse.json([round])),
  http.post(`${API}/rounds/${ROUND.id}/transitions`, async ({ request }) => {
    const { to, reason } = (await request.json()) as { to: RoundStatus; reason?: string };
    sent.push({ to, reason });
    const isSuspension = to === "SUSPENDED";
    return HttpResponse.json({
      ...round,
      status: to,
      ...(isSuspension && { statusBeforeSuspend: round.status, statusReason: reason }),
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  round = ROUND;
  sent = [];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderPanel(role: SchoolRole = "SCHOOL_ADMIN") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryClientProvider client={client}>
        <SchoolRoleContext value={role}>
          <SchoolRoundPanel id={ROUND.id} />
        </SchoolRoleContext>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

async function open(changes: Partial<SchoolRoundDto> = {}, role?: SchoolRole) {
  round = { ...ROUND, ...changes };
  renderPanel(role);
  await waitFor(() => expect(screen.queryByText(text.loading)).toBeNull());
}

const button = (name: string) => screen.getByRole("button", { name });
const buttonNames = () => screen.queryAllByRole("button").map(({ textContent }) => textContent);
const movedTo = (status: RoundStatus) =>
  screen.findByText(text.moved.replace("{status}", text.statuses[status]));

it("shows the round, its status and how far it has come", async () => {
  await open({ status: "FUNDRAISING" });

  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("სატესტო პროგრამა, რაუნდი 2");
  expect(screen.getByText(text.statuses.FUNDRAISING)).toBeTruthy();
  const stages = within(screen.getByRole("list", { name: text.stages.label }));
  const current = stages.getAllByRole("listitem").filter((item) => item.ariaCurrent === "step");
  expect(current.map(({ textContent }) => textContent)).toEqual([text.stages.FUNDRAISING]);
});

it("leads the accountant, and not the admin, to the donations", async () => {
  const link = () => screen.queryByRole("link", { name: schoolPledges.title });
  await open({ status: "DISBURSING" }, "SCHOOL_ACCOUNTANT");
  expect(link()?.getAttribute("href")).toBe("/school/rounds/test-round/pledges");
  cleanup();

  await open({ status: "DISBURSING" });
  expect(link()).toBeNull();
  cleanup();

  await open({ status: "READY" }, "SCHOOL_ACCOUNTANT");
  expect(link()).toBeNull();
});

it("says that the school has no such round", async () => {
  await open({ id: "test-other" });

  expect(screen.getByText(text.notFound)).toBeTruthy();
});

it("has a title while it loads and when it cannot be loaded", async () => {
  server.use(http.get(`${API}/rounds`, () => HttpResponse.json({}, { status: 500 })));
  renderPanel();
  const titleOf = () => screen.getByRole("heading", { level: 1 }).textContent;

  expect(screen.getByText(text.loading)).toBeTruthy();
  expect(titleOf()).toBe(text.roundTitle);
  expect(await screen.findByText(text.loadFailed)).toBeTruthy();
  expect(titleOf()).toBe(text.roundTitle);
});

describe("the buttons", () => {
  const ADMIN_BUTTONS: Record<RoundStatus, string[]> = {
    DRAFT: [transitions.IN_REVIEW.action],
    IN_REVIEW: [],
    READY: [transitions.FUNDRAISING.action, transitions.SUSPENDED.action],
    FUNDRAISING: [transitions.DISBURSING.action, transitions.SUSPENDED.action],
    DISBURSING: [],
    CLOSED: [],
    SUSPENDED: [],
    CANCELLED: [],
  };

  it.each(roundStatusSchema.options)("in %s are what the role may do", async (status) => {
    await open({ status });
    expect(buttonNames()).toEqual(ADMIN_BUTTONS[status]);
    cleanup();

    await open({ status }, "SCHOOL_ACCOUNTANT");
    expect(buttonNames()).toEqual([]);
  });
});

it.each([
  ["DRAFT", "IN_REVIEW"],
  ["READY", "FUNDRAISING"],
] as const)("moves from %s to %s at once and announces it", async (status, to) => {
  await open({ status });

  fireEvent.click(button(transitions[to].action));

  const note = await movedTo(to);
  expect(note.closest("[aria-live=polite]")).toBe(document.activeElement);
  expect(sent).toEqual([{ to, reason: undefined }]);
  expect(screen.getByText(text.statuses[to])).toBeTruthy();
});

it.each([
  [
    "every missing condition once",
    {
      code: "ROUND_TRANSITION_CONDITION_NOT_MET",
      errors: [
        { path: "goalTetri", code: "TERMS_INCOMPLETE" },
        { path: "taxNote", code: "TERMS_INCOMPLETE" },
        { path: "recipientId", code: "RECIPIENT_NOT_VERIFIED" },
      ],
    },
    `${conditions.TERMS_INCOMPLETE} ${conditions.RECIPIENT_NOT_VERIFIED}`,
  ],
  [
    "a status that has changed",
    { code: "ROUND_TRANSITION_NOT_ALLOWED" },
    errors.ROUND_TRANSITION_NOT_ALLOWED,
  ],
  ["an unknown error", {}, transitions.IN_REVIEW.failed],
])("explains %s", async (_name, problem, message) => {
  server.use(
    http.post(`${API}/rounds/${ROUND.id}/transitions`, () =>
      HttpResponse.json(problem, { status: 409 }),
    ),
  );
  await open();

  fireEvent.click(button(transitions.IN_REVIEW.action));

  const note = await screen.findByText(message);
  expect(note.closest("[aria-live=polite]")).toBeTruthy();
  expect(button(transitions.IN_REVIEW.action).ariaDisabled).toBeNull();
});

it("asks before it closes the fundraising early", async () => {
  await open({ status: "FUNDRAISING" });
  fireEvent.click(button(transitions.DISBURSING.action));
  const dialog = within(await screen.findByRole("alertdialog"));
  expect(dialog.getByText(transitions.DISBURSING.text)).toBeTruthy();
  expect(sent).toEqual([]);

  fireEvent.click(dialog.getByRole("button", { name: transitions.DISBURSING.action }));

  expect(await movedTo("DISBURSING")).toBeTruthy();
  expect(sent).toEqual([{ to: "DISBURSING", reason: undefined }]);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("suspends only with a reason, and warns that it is public", async () => {
  await open({ status: "READY" });
  fireEvent.click(button(transitions.SUSPENDED.action));
  const dialog = within(await screen.findByRole("alertdialog"));
  expect(dialog.getByText(transitions.reasonIsPublic)).toBeTruthy();
  const confirm = dialog.getByRole("button", { name: transitions.SUSPENDED.action });
  const reason = dialog.getByLabelText(transitions.reason);

  fireEvent.click(confirm);
  const missing = dialog.getByText(transitions.SUSPENDED.reasonMissing);
  expect(document.activeElement).toBe(reason);
  const described = reason.getAttribute("aria-describedby")?.split(" ") ?? [];
  expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
    transitions.reasonIsPublic,
    missing.textContent,
  ]);
  expect(sent).toEqual([]);
  fireEvent.change(reason, { target: { value: "სატესტო მიზეზი" } });
  fireEvent.click(confirm);

  expect(await movedTo("SUSPENDED")).toBeTruthy();
  expect(sent).toEqual([{ to: "SUSPENDED", reason: "სატესტო მიზეზი" }]);
  expect(screen.getByText(text.stopped.SUSPENDED)).toBeTruthy();
  expect(screen.getByText(text.stopped.reason.replace("{reason}", "სატესტო მიზეზი"))).toBeTruthy();
});

it("opens the question about a reason again without the old error", async () => {
  await open({ status: "READY" });
  fireEvent.click(button(transitions.SUSPENDED.action));
  const first = within(await screen.findByRole("alertdialog"));
  fireEvent.click(first.getByRole("button", { name: transitions.SUSPENDED.action }));
  expect(first.getByText(transitions.SUSPENDED.reasonMissing)).toBeTruthy();
  fireEvent.click(first.getByRole("button", { name: panel.back }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

  fireEvent.click(button(transitions.SUSPENDED.action));

  const second = within(await screen.findByRole("alertdialog"));
  expect(second.queryByText(transitions.SUSPENDED.reasonMissing)).toBeNull();
  expect(second.getByLabelText(transitions.reason).ariaInvalid).not.toBe("true");
});

it("does not suspend while the start is being saved", async () => {
  const answer = vi.fn(() => new Promise<never>(() => {}));
  server.use(http.post(`${API}/rounds/${ROUND.id}/transitions`, answer));
  await open({ status: "READY" });

  fireEvent.click(button(transitions.FUNDRAISING.action));
  fireEvent.click(button(transitions.SUSPENDED.action));

  expect(button(transitions.SUSPENDED.action).ariaDisabled).toBe("true");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  // Otherwise the next test would get the request.
  await waitFor(() => expect(answer).toHaveBeenCalledOnce());
});

describe("the operator's note", () => {
  it("shows on a returned draft", async () => {
    await open({ reviewNote: "სატესტო შენიშვნა" });

    expect(screen.getByText(text.reviewNote)).toBeTruthy();
    expect(screen.getByText("სატესტო შენიშვნა")).toBeTruthy();
  });

  it("does not show after the round was sent again", async () => {
    await open({ status: "IN_REVIEW", reviewNote: "სატესტო შენიშვნა" });

    expect(screen.queryByText("სატესტო შენიშვნა")).toBeNull();
  });
});
