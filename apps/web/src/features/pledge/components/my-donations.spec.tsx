// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { QueryProvider } from "@/features/auth/components/query-provider";
import { MyDonations } from "./my-donations";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const { myDonations: text, pledgeStatus } = messages;
const API = `${location.origin}/api/v1/me/pledges`;
const donation = (status: string, code: string) => ({
  referenceCode: code,
  status,
  amountTetri: "5000",
  createdAt: "2027-01-20T12:00:00.000Z",
  expiresAt: "2027-02-03T12:00:00.000Z",
  round: { id: "testround", number: 2, program: { title: "სატესტო პროგრამა" } },
  school: { name: "სატესტო სკოლა", slug: "test-school" },
  statusUrl: `http://localhost:3000/pledges/${code}?t=test-token`,
  receivedTetri: status === "CONFIRMED" ? "4550" : null,
});
const FIRST_PAGE = [donation("PENDING", "FSV-AAAA"), donation("CONFIRMED", "FSV-BBBB")];
const SECOND_PAGE = [donation("EXPIRED", "FSV-CCCC"), donation("CANCELLED", "FSV-DDDD")];

const server = setupServer(
  http.get(API, ({ request }) =>
    HttpResponse.json(
      new URL(request.url).searchParams.get("cursor") === "next"
        ? { items: SECOND_PAGE, nextCursor: null }
        : { items: FIRST_PAGE, nextCursor: "next" },
    ),
  ),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

const renderList = () =>
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryProvider>
        <MyDonations />
      </QueryProvider>
    </NextIntlClientProvider>,
  );
const donations = async () =>
  within(await screen.findByRole("list", { name: text.title })).getAllByRole("listitem");
const linkOf = (item?: HTMLElement) => item?.querySelector("a")?.getAttribute("href");

it("shows the amount, the day, the school with the round and the status", async () => {
  renderList();

  const [pending, confirmed] = await donations();

  for (const part of [
    "50,00\u00a0₾",
    "20 იანვარი, 2027",
    "სატესტო სკოლა, რაუნდი 2",
    pledgeStatus.short.PENDING,
  ]) {
    expect(pending?.textContent).toContain(part);
  }
  expect(linkOf(pending)).toBe("http://localhost:3000/pledges/FSV-AAAA?t=test-token");
  expect(confirmed?.textContent).toContain(pledgeStatus.short.CONFIRMED);
  // What was received, not what was promised.
  expect(confirmed?.textContent).toContain("45,50\u00a0₾");
  expect(confirmed?.textContent).not.toContain("50,00");
  expect(linkOf(confirmed)).toBe("/rounds/testround");
});

it("shows the promised amount while the previous API sends no received one", async () => {
  const previous = { ...donation("CONFIRMED", "FSV-BBBB"), receivedTetri: undefined };
  server.use(http.get(API, () => HttpResponse.json({ items: [previous], nextCursor: null })));
  renderList();

  const [confirmed] = await donations();
  expect(confirmed?.textContent).toContain("50,00\u00a0₾");
});

it("loads more and moves the focus to the first new donation", async () => {
  renderList();

  fireEvent.click(await screen.findByRole("button", { name: text.loadMore }));

  await waitFor(async () => expect(await donations()).toHaveLength(4));
  const [, , expired, cancelled] = await donations();
  expect(document.activeElement).toBe(expired);
  expect(expired?.textContent).toContain(pledgeStatus.short.EXPIRED);
  expect(cancelled?.textContent).toContain(pledgeStatus.short.CANCELLED);
  expect(linkOf(expired)).toBeUndefined();
  expect(screen.queryByRole("button", { name: text.loadMore })).toBeNull();
});

it("leads to the schools when there are no donations", async () => {
  server.use(http.get(API, () => HttpResponse.json({ items: [], nextCursor: null })));
  renderList();

  expect(await screen.findByText(text.empty)).toBeTruthy();
  expect(screen.getByRole("link", { name: text.chooseSchool }).getAttribute("href")).toBe(
    "/schools",
  );
});

it("sends a visitor whose session has ended to the login page", async () => {
  server.use(http.get(API, () => HttpResponse.json({ code: "UNAUTHORIZED" }, { status: 401 })));
  renderList();

  await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringMatching(/^\/login\?/)));
});
