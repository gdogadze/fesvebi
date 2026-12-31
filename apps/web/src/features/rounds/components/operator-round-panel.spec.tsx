// @vitest-environment jsdom
import type { OperatorRoundPageDtoItemsItem } from "@fesvebi/api-client";
import { formatGel } from "@fesvebi/shared/money";
import { type RoundStatus, roundStatusSchema } from "@fesvebi/shared/rounds/status";
import { schoolRoundSchema } from "@fesvebi/shared/rounds/terms";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryProvider } from "@/features/auth/components/query-provider";
import messages from "../../../../messages/ka.json";
import { OperatorRoundPanel } from "./operator-round-panel";

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const { operatorRounds: text, operatorLedger, rounds, recipients, errors, panel } = messages;
const { transitions } = rounds;
const API = `${location.origin}/api/v1/operator/rounds`;
const NOTE = "სატესტო შენიშვნა";

type OperatorRound = OperatorRoundPageDtoItemsItem;
const ROUND: OperatorRound = {
  id: "test-1",
  number: 2,
  status: "IN_REVIEW",
  statusBeforeSuspend: null,
  statusReason: null,
  reviewNote: null,
  goalTetri: "100000",
  minScholarshipNetTetri: "50000",
  selectionCriteria: "სატესტო კრიტერიუმი",
  eligibleGroup: "სატესტო ჯგუფი",
  allocationRule: "სატესტო განაწილება",
  taxNote: "სატესტო გადასახადი",
  refundPolicy: "სატესტო დაბრუნება",
  feePolicy: "სატესტო საკომისიო",
  fundraisingStartsAt: "2027-01-15",
  fundraisingEndsAt: "2027-02-15",
  disbursementDeadline: "2027-03-15",
  carryoverDeadline: "2027-09-01",
  recipientId: "test-recipient",
  disburserId: "test-disburser",
  previousRoundId: "test-previous",
  previousRoundNumber: 1,
  school: { name: "სატესტო სკოლა 1", slug: "test-1" },
  program: { title: "სატესტო პროგრამა" },
  recipient: {
    legalName: "სატესტო მიმღები",
    type: "SCHOOL",
    verifiedAt: "2027-01-01T10:00:00.000Z",
  },
  disburser: { legalName: "სატესტო პარტნიორი", type: "PARTNER", verifiedAt: null },
};
const TITLE = "სატესტო პროგრამა, რაუნდი 2";

let stored: OperatorRound[];
/** The changes that reached the API. */
let sent: unknown[];

const server = setupServer(
  http.get(API, ({ request }) => {
    const { searchParams } = new URL(request.url);
    const found = stored.filter(({ status }) => status === searchParams.get("status"));
    const start = Number(searchParams.get("cursor") ?? 0);
    const end = start + 2;
    return HttpResponse.json({
      items: found.slice(start, end),
      nextCursor: end < found.length ? String(end) : null,
    });
  }),
  http.post(`${API}/:id/transitions`, async ({ params, request }) => {
    const { to, reason } = (await request.json()) as { to: RoundStatus; reason?: string };
    sent.push({ id: params.id, to, reason });
    const before = stored.find(({ id }) => id === params.id) ?? ROUND;
    const isStop = to === "SUSPENDED" || to === "CANCELLED";
    const after: OperatorRound = {
      ...before,
      status: to,
      statusBeforeSuspend: to === "SUSPENDED" ? before.status : null,
      statusReason: isStop ? (reason ?? null) : null,
      reviewNote: to === "DRAFT" ? (reason ?? null) : before.reviewNote,
    };
    stored = stored.map((round) => (round.id === after.id ? after : round));
    // The answer is the round as its school sees it.
    const fields = Object.entries(after).filter(([name]) => name in schoolRoundSchema.shape);
    return HttpResponse.json(Object.fromEntries(fields));
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  stored = [ROUND];
  sent = [];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

const renderPanel = () =>
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryProvider>
        <OperatorRoundPanel />
      </QueryProvider>
    </NextIntlClientProvider>,
  );

const button = (name: string) => screen.getByRole("button", { name });
const list = () => screen.findByRole("list", { name: rounds.title });
const listed = async () =>
  within(await list())
    .getAllByRole("button")
    .map(({ textContent }) => textContent);
const movedTo = (status: RoundStatus) =>
  screen.findByText(rounds.moved.replace("{status}", rounds.statuses[status]));

/** Opens the page of the only round in the list. */
async function open(changes: Partial<OperatorRound> = {}) {
  const round = { ...ROUND, ...changes };
  stored = [round];
  renderPanel();
  if (round.status !== "IN_REVIEW") fireEvent.click(button(rounds.statuses[round.status]));
  fireEvent.click(within(await list()).getByRole("button"));
  return screen.getByRole("heading", { level: 1, name: TITLE });
}

/** The value next to a name in the list of terms. */
const term = (name: string) => screen.getByText(name, { selector: "dt" }).nextSibling?.textContent;

describe("the list", () => {
  it("begins with the rounds to review and changes with the status", async () => {
    const ready = { ...ROUND, id: "test-2", status: "READY" as const };
    stored = [ROUND, { ...ready, school: { name: "სატესტო სკოლა 2", slug: "test-2" } }];
    renderPanel();

    expect(await listed()).toEqual([`სატესტო სკოლა 1${TITLE}`]);
    fireEvent.click(button(rounds.statuses.READY));
    await waitFor(async () => expect(await listed()).toEqual([`სატესტო სკოლა 2${TITLE}`]));
    fireEvent.click(button(rounds.statuses.CLOSED));
    expect(await screen.findByText(text.empty)).toBeTruthy();
  });

  it("loads the next page", async () => {
    stored = ["test-1", "test-2", "test-3"].map((id) => ({ ...ROUND, id }));
    renderPanel();
    expect(await listed()).toHaveLength(2);

    fireEvent.click(button(panel.showMore));

    await waitFor(async () => expect(await listed()).toHaveLength(3));
  });
});

describe("the page of a round", () => {
  it("takes the place and the focus of the list, and gives them back", async () => {
    const heading = await open();
    expect(document.activeElement).toBe(heading);
    expect(screen.queryByRole("list", { name: rounds.title })).toBeNull();

    fireEvent.click(button(rounds.title));

    expect(document.activeElement).toBe(within(await list()).getByRole("button"));
  });

  it("opens the ledger of the round in its place and comes back", async () => {
    server.use(
      http.get(`${API}/test-1/ledger`, () => HttpResponse.json({ items: [], nextCursor: null })),
    );
    await open();

    fireEvent.click(button(operatorLedger.title));

    const heading = screen.getByRole("heading", { level: 1, name: operatorLedger.title });
    expect(document.activeElement).toBe(heading);
    expect(await screen.findByText(operatorLedger.empty)).toBeTruthy();
    fireEvent.click(button(TITLE));
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: TITLE }));
  });

  it("shows all terms and whose bank details are verified", async () => {
    await open();

    expect(term(text.school)).toBe("სატესტო სკოლა 1");
    expect(term(rounds.columns.goal)).toBe(formatGel(100000n));
    expect(term(text.minScholarship)).toBe(`${formatGel(50000n)} ${text.inHand}`);
    expect(term(rounds.terms.recipientId)).toBe(
      `სატესტო მიმღები, ${recipients.types.SCHOOL}${recipients.verified}`,
    );
    expect(term(rounds.terms.disburserId)).toBe(
      `სატესტო პარტნიორი, ${recipients.types.PARTNER}${recipients.unverified}`,
    );
    for (const name of [
      "selectionCriteria",
      "eligibleGroup",
      "allocationRule",
      "taxNote",
      "refundPolicy",
      "feePolicy",
    ] as const) {
      expect(term(rounds.terms[name])).toBe(ROUND[name]);
    }
    expect(term(rounds.columns.fundraising)).toBe("15 იანვარი – 15 თებერვალი, 2027");
    expect(term(text.disbursementDeadline)).toBe("15 მარტი, 2027");
    expect(term(text.carryoverDeadline)).toBe("1 სექტემბერი, 2027");
    expect(term(rounds.terms.previousRoundId)).toBe("რაუნდი 1");
  });

  it("writes the year of the start when the period ends in another one", async () => {
    await open({ fundraisingStartsAt: "2026-12-15" });

    expect(term(rounds.columns.fundraising)).toBe("15 დეკემბერი, 2026 – 15 თებერვალი, 2027");
  });

  it("gives the focus to the title when the round has left the list meanwhile", async () => {
    await open();
    stored = [];
    const answer = vi.fn(() => HttpResponse.json({ items: [], nextCursor: null }));
    server.use(http.get(API, answer));
    fireEvent(document, new Event("visibilitychange", { bubbles: true }));
    await waitFor(() => expect(answer).toHaveBeenCalled());
    // The page shows nothing of the new list, so there is no text to wait for.
    await new Promise((resolve) => setTimeout(resolve, 50));

    fireEvent.click(button(rounds.title));

    expect(document.activeElement).toBe(screen.getByRole("heading", { name: rounds.title }));
  });

  it("tells what a draft lacks, and leaves it out of a cancelled round", async () => {
    await open({ status: "DRAFT", goalTetri: null, recipient: null });
    expect(term(rounds.columns.goal)).toBe(rounds.notSet);
    expect(term(rounds.terms.recipientId)).toBe(rounds.notSet);
    cleanup();

    await open({ status: "CANCELLED", statusReason: NOTE, goalTetri: null });
    expect(screen.queryByText(rounds.columns.goal)).toBeNull();
    expect(screen.getByText(rounds.stopped.reason.replace("{reason}", NOTE))).toBeTruthy();
  });

  it("notices that the school has changed its bank details", async () => {
    await open();
    expect(screen.getByText(recipients.verified)).toBeTruthy();

    stored = [
      { ...ROUND, recipient: { legalName: "სატესტო მიმღები", type: "SCHOOL", verifiedAt: null } },
    ];
    fireEvent(document, new Event("visibilitychange", { bubbles: true }));

    await waitFor(() => expect(screen.queryByText(recipients.verified)).toBeNull());
    expect(screen.getAllByText(recipients.unverified)).toHaveLength(2);
  });
});

describe("the decision", () => {
  const { SUSPENDED, CANCELLED } = transitions;
  const BUTTONS: Record<RoundStatus, string[]> = {
    DRAFT: [CANCELLED.action],
    IN_REVIEW: [text.approval.action, text.return.action, CANCELLED.action],
    READY: [text.return.action, SUSPENDED.action, CANCELLED.action],
    FUNDRAISING: [SUSPENDED.action, CANCELLED.action],
    DISBURSING: [],
    CLOSED: [],
    SUSPENDED: [text.resumption.action, CANCELLED.action],
    CANCELLED: [],
  };

  it.each(roundStatusSchema.options)("in %s offers only what is allowed", async (status) => {
    await open({ status, statusBeforeSuspend: status === "SUSPENDED" ? "READY" : null });

    const names = screen.getAllByRole("button").map(({ textContent }) => textContent);
    expect(names).toEqual([rounds.title, operatorLedger.title, ...BUTTONS[status]]);
    expect(screen.queryByLabelText(text.note) !== null).toBe(
      BUTTONS[status].includes(text.return.action),
    );
  });

  it("approves without a note, announces it and leaves the list", async () => {
    await open();

    fireEvent.click(button(text.approval.action));

    const note = await movedTo("READY");
    expect(note.closest("[aria-live=polite]")).toBe(document.activeElement);
    expect(sent).toEqual([{ id: "test-1", to: "READY", reason: undefined }]);
    expect(term(text.school)).toBe("სატესტო სკოლა 1");
    expect(screen.queryByRole("button", { name: text.approval.action })).toBeNull();
    fireEvent.click(button(rounds.title));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: rounds.title }));
    expect(await screen.findByText(text.empty)).toBeTruthy();
  });

  it.each(["IN_REVIEW", "READY"] as const)("returns from %s only with a note", async (status) => {
    await open({ status });
    const field = screen.getByLabelText(text.note);
    fireEvent.change(field, { target: { value: "  " } });

    fireEvent.click(button(text.return.action));
    expect(screen.getByText(text.noteMissing)).toBeTruthy();
    expect(document.activeElement).toBe(field);
    expect(sent).toEqual([]);
    fireEvent.change(field, { target: { value: NOTE } });
    fireEvent.click(button(text.return.action));

    expect(await movedTo("DRAFT")).toBeTruthy();
    expect(sent).toEqual([{ id: "test-1", to: "DRAFT", reason: NOTE }]);
    expect(screen.getByText(NOTE)).toBeTruthy();
  });

  it.each([
    ["FUNDRAISING", "SUSPENDED"],
    ["IN_REVIEW", "CANCELLED"],
  ] as const)("from %s to %s asks for the public reason first", async (status, to) => {
    await open({ status });
    fireEvent.click(button(transitions[to].action));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText(transitions[to].text)).toBeTruthy();
    expect(dialog.getByText(transitions.reasonIsPublic)).toBeTruthy();
    const confirm = dialog.getByRole("button", { name: transitions[to].action });

    fireEvent.click(confirm);
    expect(dialog.getByText(transitions[to].reasonMissing)).toBeTruthy();
    expect(sent).toEqual([]);
    fireEvent.change(dialog.getByLabelText(transitions.reason), { target: { value: NOTE } });
    fireEvent.click(confirm);

    expect(await movedTo(to)).toBeTruthy();
    expect(sent).toEqual([{ id: "test-1", to, reason: NOTE }]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText(rounds.stopped.reason.replace("{reason}", NOTE))).toBeTruthy();
  });

  it.each(roundStatusSchema.options.filter((status) => BUTTONS[status].includes(CANCELLED.action)))(
    "in %s says whether cancelling makes the terms public",
    async (status) => {
      await open({ status, statusBeforeSuspend: status === "SUSPENDED" ? "READY" : null });

      fireEvent.click(button(CANCELLED.action));

      const dialog = within(await screen.findByRole("alertdialog"));
      const isShown = dialog.queryByText(transitions.termsBecomePublic) !== null;
      expect(isShown).toBe(status === "DRAFT" || status === "IN_REVIEW");
    },
  );

  it("does not suspend or cancel while another decision is being saved", async () => {
    const answer = vi.fn(() => new Promise<never>(() => {}));
    server.use(http.post(`${API}/:id/transitions`, answer));
    await open({ status: "READY" });
    fireEvent.change(screen.getByLabelText(text.note), { target: { value: NOTE } });

    fireEvent.click(button(text.return.action));

    for (const { action } of [SUSPENDED, CANCELLED]) {
      expect(button(action).ariaDisabled).toBe("true");
      fireEvent.click(button(action));
      expect(screen.queryByRole("alertdialog")).toBeNull();
    }
    // Otherwise the next test would get the request.
    await waitFor(() => expect(answer).toHaveBeenCalledOnce());
  });

  it("resumes a round where it was suspended", async () => {
    await open({ status: "SUSPENDED", statusBeforeSuspend: "FUNDRAISING", statusReason: NOTE });
    const { FUNDRAISING } = rounds.statuses;
    expect(screen.getByText(text.resumption.hint.replace("{status}", FUNDRAISING))).toBeTruthy();

    fireEvent.click(button(text.resumption.action));

    expect(await movedTo("FUNDRAISING")).toBeTruthy();
    expect(sent).toEqual([{ id: "test-1", to: "FUNDRAISING", reason: undefined }]);
    expect(screen.queryByText(rounds.stopped.SUSPENDED)).toBeNull();
  });

  it.each([
    ["a suspended school", 403, "SCHOOL_SUSPENDED", errors.SCHOOL_SUSPENDED],
    ["an unknown error", 500, "INTERNAL_SERVER_ERROR", text.approval.failed],
  ])("explains %s and keeps the note", async (_name, status, code, message) => {
    server.use(http.post(`${API}/:id/transitions`, () => HttpResponse.json({ code }, { status })));
    await open();
    fireEvent.change(screen.getByLabelText(text.note), { target: { value: NOTE } });

    fireEvent.click(button(text.approval.action));

    const failure = await screen.findByText(message);
    expect(failure.closest("[aria-live=polite]")).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>(text.note).value).toBe(NOTE);
    expect(button(text.approval.action).ariaDisabled).toBeNull();
  });
});
