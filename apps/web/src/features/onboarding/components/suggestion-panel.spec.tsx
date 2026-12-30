// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { QueryProvider } from "@/features/auth/components/query-provider";
import { SuggestionPanel } from "./suggestion-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const { suggestions: text, panel } = messages;
const API = `${location.origin}/api/v1/operator/suggestions`;

const FULL = {
  id: "test-1",
  schoolName: "სატესტო სკოლა 1",
  municipality: { id: "test-1", nameKa: "სატესტო მუნიციპალიტეტი" },
  message: "სატესტო მიზეზი",
  suggesterEmail: "guest@example.com",
  // Already the 10th in Tbilisi.
  createdAt: "2027-01-09T21:00:00.000Z",
};
const SHORT = {
  id: "test-2",
  schoolName: "სატესტო სკოლა 2",
  municipality: null,
  message: null,
  suggesterEmail: null,
  createdAt: "2027-01-07T08:00:00.000Z",
};

const server = setupServer(
  http.get(API, ({ request }) =>
    HttpResponse.json(
      new URL(request.url).searchParams.get("cursor") === SHORT.id
        ? { items: [SHORT], nextCursor: null }
        : { items: [FULL], nextCursor: SHORT.id },
    ),
  ),
);

// The day of the test data, so its dates need no year. Only the clock is fake, not the timers.
beforeEach(
  () => void vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-02-12T08:00:00.000Z") }),
);

afterEach(() => void vi.useRealTimers());

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderPanel() {
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryProvider>
        <SuggestionPanel />
      </QueryProvider>
    </NextIntlClientProvider>,
  );
}

const listed = () =>
  within(screen.getByRole("list", { name: text.title }))
    .getAllByRole("button")
    .map(({ textContent }) => textContent);
const open = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
const details = () => screen.getAllByRole("definition").map(({ textContent }) => textContent);

it("shows the suggestions page by page, with the municipality when there is one", async () => {
  renderPanel();

  fireEvent.click(await screen.findByRole("button", { name: panel.showMore }));

  await waitFor(() =>
    expect(listed()).toEqual([
      "სატესტო სკოლა 1სატესტო მუნიციპალიტეტი, 10 იანვარი",
      "სატესტო სკოლა 27 იანვარი",
    ]),
  );
  expect(screen.queryByRole("button", { name: panel.showMore })).toBeNull();
});

it("shows what the visitor sent, moves the focus there and leaves out empty rows", async () => {
  renderPanel();
  await screen.findByText(text.choose);

  await open(FULL.schoolName);

  expect(document.activeElement).toBe(screen.getByRole("heading", { name: FULL.schoolName }));
  expect(details()).toEqual([
    "10 იანვარი",
    FULL.municipality.nameKa,
    FULL.message,
    FULL.suggesterEmail,
  ]);

  fireEvent.click(screen.getByRole("button", { name: panel.showMore }));
  await open(SHORT.schoolName);

  expect(document.activeElement).toBe(screen.getByRole("heading", { name: SHORT.schoolName }));
  expect(details()).toEqual(["7 იანვარი"]);
});

it("adds the year to a day of another year", async () => {
  vi.setSystemTime(new Date("2028-01-02T08:00:00.000Z"));
  renderPanel();

  await screen.findByText("სატესტო მუნიციპალიტეტი, 10 იანვარი, 2027");
});

it("says when there is nothing", async () => {
  server.use(http.get(API, () => HttpResponse.json({ items: [], nextCursor: null })));
  renderPanel();

  expect(await screen.findByText(text.empty)).toBeTruthy();
});
