// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { QueryProvider } from "@/features/auth/components/query-provider";
import { ApplicationReviewPanel } from "./application-review-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const { applicationReview: text, errors, panel } = messages;
const API = `${location.origin}/api/v1/operator/applications`;
const NOTE = "წერილს ხელმოწერა აკლია.";

interface Application {
  id: string;
  status: string;
  schoolName: string;
  reviewNote: string | null;
  reviewedAt: string | null;
}
let applications: Application[];
/** The decisions that reached the API. */
let sent: { path: string; body: unknown }[];
let detailRequests: number;

const PAGE_SIZE = 2;

const server = setupServer(
  http.get(API, ({ request }) => {
    const { searchParams } = new URL(request.url);
    const found = applications.filter(({ status }) => status === searchParams.get("status"));
    const start = found.findIndex(({ id }) => id === searchParams.get("cursor"));
    const rest = found.slice(Math.max(start, 0));
    return HttpResponse.json({
      items: rest.slice(0, PAGE_SIZE).map(shown),
      nextCursor: rest[PAGE_SIZE]?.id ?? null,
    });
  }),
  http.get(`${API}/:id`, ({ params }) => {
    detailRequests += 1;
    const application = applications.find(({ id }) => id === params.id);
    if (!application) return HttpResponse.json({ code: "NOT_FOUND" }, { status: 404 });
    return HttpResponse.json({
      ...shown(application),
      registryCode: "000000000",
      contactName: "სატესტო კონტაქტი",
      contactEmail: "contact@example.com",
      contactPhone: null,
      letterUrl: "https://storage.example/letter?signature=test",
    });
  }),
  http.post(`${API}/:id/:decision`, async ({ params, request }) => {
    const body = await request.text();
    sent.push({ path: request.url.replace(`${API}/`, ""), body: body ? JSON.parse(body) : null });
    const status = params.decision === "approve" ? "APPROVED" : "REJECTED";
    review(String(params.id), status);
    return HttpResponse.json({ id: params.id, status });
  }),
);

const shown = (application: Application) => ({
  ...application,
  municipality: { id: "test-1", nameKa: "სატესტო მუნიციპალიტეტი" },
  // Already the 10th in Tbilisi.
  createdAt: "2027-01-09T21:00:00.000Z",
});

function review(id: string, status: string) {
  applications = applications.map((application) =>
    application.id === id
      ? {
          ...application,
          status,
          reviewNote: status === "REJECTED" ? NOTE : null,
          reviewedAt: "2027-02-12T08:00:00.000Z",
        }
      : application,
  );
}

// The day of the test data, so its dates need no year. Only the clock is fake, not the timers.
beforeEach(
  () => void vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-02-12T08:00:00.000Z") }),
);

afterEach(() => void vi.useRealTimers());

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  applications = [1, 2, 3].map((number) => ({
    id: `test-${number}`,
    status: "SUBMITTED",
    schoolName: `სატესტო სკოლა ${number}`,
    reviewNote: null,
    reviewedAt: null,
  }));
  sent = [];
  detailRequests = 0;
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
        <ApplicationReviewPanel />
      </QueryProvider>
    </NextIntlClientProvider>,
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const listed = () =>
  within(screen.getByRole("list", { name: text.list }))
    .getAllByRole("button")
    .map(({ textContent }) => textContent);

async function open(number: number) {
  fireEvent.click(
    await screen.findByRole("button", { name: new RegExp(`^სატესტო სკოლა ${number}`) }),
  );
  return screen.findByRole("heading", { name: `სატესტო სკოლა ${number}` });
}

describe("the list", () => {
  it("shows the waiting applications with their day, page by page", async () => {
    renderPanel();

    const showMore = await screen.findByRole("button", { name: panel.showMore });
    showMore.focus();
    fireEvent.click(showMore);

    await waitFor(() => expect(listed()).toHaveLength(3));
    expect(document.activeElement?.textContent).toBe(listed()[2]);
    expect(listed()[0]).toBe("სატესტო სკოლა 1სატესტო მუნიციპალიტეტი, 10 იანვარი");
    expect(screen.queryByRole("button", { name: panel.showMore })).toBeNull();
    // Opening an application is recorded, so none is opened by itself.
    expect(detailRequests).toBe(0);
  });

  it("filters by status and closes the open application", async () => {
    review("test-2", "REJECTED");
    renderPanel();
    await open(1);

    fireEvent.click(button(text.statuses.REJECTED));

    await waitFor(() => expect(listed()).toHaveLength(1));
    expect(listed()[0]).toContain("სატესტო სკოლა 2");
    expect(button(text.statuses.REJECTED).getAttribute("aria-pressed")).toBe("true");
    expect(button(text.statuses.SUBMITTED).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it.each([
    ["again when it has loaded", 0, 2],
    ["not again when the user has scrolled meanwhile", 300, 1],
  ])("brings the detail into view %s", async (_name, scrolledBy, times) => {
    let answerDetail: (() => void) | undefined;
    server.use(
      http.get(`${API}/:id`, async () => {
        await new Promise<void>((resolve) => (answerDetail = resolve));
        return undefined;
      }),
    );
    renderPanel();
    const area = (await screen.findByText(text.choose)).parentElement as HTMLElement;
    const scrollIntoView = vi.fn();
    area.scrollIntoView = scrollIntoView;
    area.getBoundingClientRect = () => new DOMRect(0, 2_000);
    fireEvent.click(screen.getByRole("button", { name: /^სატესტო სკოლა 1/ }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    vi.stubGlobal("scrollY", window.scrollY + scrolledBy);
    await waitFor(() => expect(answerDetail).toBeDefined());

    answerDetail?.();

    const heading = await screen.findByRole("heading");
    expect(document.activeElement).toBe(heading);
    expect(scrollIntoView).toHaveBeenCalledTimes(times);
    vi.unstubAllGlobals();
  });

  it("announces an empty list after a change of the filter, without a hint to choose", async () => {
    renderPanel();
    expect(await screen.findByText(text.choose)).toBeTruthy();
    const status = screen.getByRole("status");

    fireEvent.click(button(text.statuses.REJECTED));

    await waitFor(() => expect(status.textContent).toBe(text.empty));
    // The same element: a new live region is not announced.
    expect(status.isConnected).toBe(true);
    expect(screen.queryByText(text.choose)).toBeNull();
  });

  it("moves the focus to the detail at once, and brings it into view on a phone", async () => {
    let answerDetail = () => {};
    server.use(
      http.get(`${API}/:id`, async () => {
        await new Promise<void>((resolve) => (answerDetail = resolve));
        return undefined;
      }),
    );
    renderPanel();
    const item = await screen.findByRole("button", { name: /^სატესტო სკოლა 1/ });
    const scrollIntoView = vi.fn();
    const area = screen.getByText(text.choose).parentElement as HTMLElement;
    area.scrollIntoView = scrollIntoView;
    area.getBoundingClientRect = () => new DOMRect(0, 2_000);
    item.focus();

    fireEvent.click(item);

    expect(screen.getByText(text.loading).parentElement).toBe(area);
    expect(document.activeElement).toBe(area);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      answerDetail();
      expect(screen.getByRole("heading")).toBeTruthy();
    });

    // Also when the open item is chosen again.
    item.focus();
    fireEvent.click(item);
    expect(document.activeElement).toBe(screen.getByRole("heading"));
    expect(scrollIntoView).toHaveBeenCalledTimes(3);
  });

  it("explains a failure and loads again", async () => {
    server.use(http.get(API, () => HttpResponse.json({}, { status: 500 })));
    renderPanel();

    const alert = await screen.findByRole("alert", {}, { timeout: 10_000 });
    expect(alert.textContent).toContain(text.listFailed);
    server.resetHandlers();
    button(panel.retry).focus();
    fireEvent.click(button(panel.retry));

    expect(document.activeElement).not.toBe(document.body);
    await waitFor(() => expect(listed()).toHaveLength(2));
  }, 15_000);

  it("explains a refusal at once, without a button that cannot help", async () => {
    server.use(http.get(API, () => HttpResponse.json({ code: "FORBIDDEN" }, { status: 403 })));
    renderPanel();

    expect((await screen.findByRole("alert")).textContent).toBe(errors.FORBIDDEN);
    expect(screen.queryByRole("button", { name: panel.retry })).toBeNull();
  });
});

describe("an open application", () => {
  it("shows the details with the link to the letter and takes the focus", async () => {
    renderPanel();

    const heading = await open(1);

    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("contact@example.com")).toBeTruthy();
    // Without a number there is no row for it.
    expect(screen.queryByText(text.contactPhone)).toBeNull();
    const letter = screen.getByRole<HTMLAnchorElement>("link", { name: text.viewLetter });
    expect(letter.href).toBe("https://storage.example/letter?signature=test");
    expect(letter.target).toBe("_blank");
  });

  it("gets a new link to the letter when the tab was hidden for long", async () => {
    let answerDetail: (() => void) | undefined;
    renderPanel();
    await open(1);
    server.use(
      http.get(`${API}/:id`, async () => {
        await new Promise<void>((resolve) => (answerDetail = resolve));
        return undefined;
      }),
    );

    screen.getByRole("link", { name: text.viewLetter }).focus();
    vi.setSystemTime(Date.now() + 6 * 60_000);
    fireEvent(document, new Event("visibilitychange", { bubbles: true }));

    const refreshing = await screen.findByRole("button", { name: text.refreshingLetter });
    expect(refreshing.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(refreshing);
    expect(screen.queryByRole("link", { name: text.viewLetter })).toBeNull();
    await waitFor(() => expect(answerDetail).toBeDefined());
    answerDetail?.();
    const link = await screen.findByRole("link", { name: text.viewLetter });
    expect(document.activeElement).toBe(link);
    expect(detailRequests).toBe(2);
  });

  it("says so when it cannot get a new link, and leaves the focus where it is", async () => {
    renderPanel();
    await open(1);
    const note = screen.getByLabelText(text.note);
    note.focus();
    server.use(
      http.get(`${API}/:id`, () => HttpResponse.json({ code: "NOT_FOUND" }, { status: 404 })),
    );

    vi.setSystemTime(Date.now() + 6 * 60_000);
    fireEvent(document, new Event("visibilitychange", { bubbles: true }));

    const failure = await screen.findByText(text.refreshLetterFailed);
    expect(failure.getAttribute("aria-live")).toBe("polite");
    expect(document.activeElement).toBe(note);
    server.resetHandlers();
    button(text.refreshLetter).focus();
    fireEvent.click(button(text.refreshLetter));
    const link = await screen.findByRole("link", { name: text.viewLetter });
    expect(document.activeElement).toBe(link);
    expect(failure.textContent).toBe("");
  });

  it("keeps the link to the letter while a decision is saved", async () => {
    renderPanel();
    await open(1);
    const link = screen.getByRole("link", { name: text.viewLetter });

    fireEvent.click(button(text.approve));

    await screen.findByText(text.approved.replace("{day}", "12 თებერვალი"));
    // The same element: it was not replaced by the button in between.
    expect(link.isConnected).toBe(true);
  });

  it("does not take the focus from the note while it is written", async () => {
    renderPanel();
    await open(1);
    const note = screen.getByLabelText(text.note);
    note.focus();

    fireEvent.change(note, { target: { value: NOTE } });
    fireEvent.change(note, { target: { value: "" } });

    expect(document.activeElement).toBe(note);
  });

  it("is approved without a note and leaves the list", async () => {
    let decide = () => {};
    server.use(
      http.post(`${API}/:id/approve`, async () => {
        await new Promise<void>((resolve) => (decide = resolve));
        return undefined;
      }),
    );
    renderPanel();
    const heading = await open(1);
    button(text.approve).focus();

    fireEvent.click(button(text.approve));
    const approving = await screen.findByRole("button", { name: text.approving });
    expect(document.activeElement).toBe(approving);
    fireEvent.click(approving);
    fireEvent.click(button(text.reject));
    await waitFor(() => {
      decide();
      expect(sent).toHaveLength(1);
    });

    const result = await screen.findByText(text.approved.replace("{day}", "12 თებერვალი"));
    expect(result.closest("[aria-live=polite]")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(sent).toEqual([{ path: "test-1/approve", body: null }]);
    expect(screen.queryByLabelText(text.note)).toBeNull();
    expect(listed().join()).not.toContain("სატესტო სკოლა 1");
  });

  it("is not rejected without a note", async () => {
    renderPanel();
    await open(1);
    const note = screen.getByLabelText(text.note);
    fireEvent.change(note, { target: { value: "  " } });

    fireEvent.click(button(text.reject));

    expect((await screen.findByRole("alert")).textContent).toBe(text.noteMissing);
    expect(note.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(note.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      text.noteMissing,
    );
    expect(document.activeElement).toBe(note);
    expect(sent).toEqual([]);
  });

  it("is rejected with the note", async () => {
    renderPanel();
    await open(1);
    fireEvent.change(screen.getByLabelText(text.note), { target: { value: ` ${NOTE} ` } });

    fireEvent.click(button(text.reject));

    await screen.findByText(text.rejected.replace("{day}", "12 თებერვალი"));
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(sent).toEqual([{ path: "test-1/reject", body: { reviewNote: NOTE } }]);
  });

  it.each([
    ["a known error", 409, "SCHOOL_ALREADY_EXISTS", errors.SCHOOL_ALREADY_EXISTS],
    ["an unknown error", 500, "INTERNAL_SERVER_ERROR", text.failed],
  ])("keeps the form and the note after %s", async (_name, status, code, message) => {
    server.use(http.post(`${API}/:id/approve`, () => HttpResponse.json({ code }, { status })));
    renderPanel();
    await open(1);
    fireEvent.change(screen.getByLabelText(text.note), { target: { value: NOTE } });
    button(text.approve).focus();

    fireEvent.click(button(text.approve));

    const note = await screen.findByText(message);
    // The error is next to the buttons, below the note.
    const field = screen.getByLabelText<HTMLTextAreaElement>(text.note);
    expect(field.compareDocumentPosition(note)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(field.value).toBe(NOTE);
    await waitFor(() => expect(button(text.approve).getAttribute("aria-disabled")).toBeNull());
    expect(document.activeElement).toBe(button(text.approve));
  });

  it("shows the decision of another operator who was faster", async () => {
    server.use(
      http.post(`${API}/:id/approve`, () => {
        review("test-1", "REJECTED");
        return HttpResponse.json({ code: "APPLICATION_ALREADY_REVIEWED" }, { status: 409 });
      }),
    );
    renderPanel();
    await open(1);

    fireEvent.click(button(text.approve));

    await screen.findByText(text.rejected.replace("{day}", "12 თებერვალი"));
    expect(screen.getByText(errors.APPLICATION_ALREADY_REVIEWED)).toBeTruthy();
    expect(screen.queryByLabelText(text.note)).toBeNull();
  });
});
