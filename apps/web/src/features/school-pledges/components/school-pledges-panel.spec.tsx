// @vitest-environment jsdom
import type { SchoolPledgePageDtoItemsItem, SchoolRoundDto } from "@fesvebi/api-client";
import type { SchoolRole } from "@fesvebi/shared/auth";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SchoolRoleContext } from "@/features/school/school-role";
import messages from "../../../../messages/ka.json";
import { SchoolPledgesPanel } from "./school-pledges-panel";

type Pledge = SchoolPledgePageDtoItemsItem;

const { schoolPledges: text, rounds, errors, panel } = messages;
const API = `${location.origin}/api/v1/school`;
const ROUND_ID = "test-round";
const PENDING: Pledge = {
  id: "test-pending",
  referenceCode: "FSV-7K3Q",
  amountTetri: "5000",
  status: "PENDING",
  donorEmail: "donor@example.com",
  createdAt: "2027-01-20T12:00:00.000Z",
  expiresAt: "2027-02-03T12:00:00.000Z",
  confirmation: null,
};
const EXPIRED: Pledge = {
  ...PENDING,
  id: "test-expired",
  referenceCode: "FSV-7K3R",
  status: "EXPIRED",
};
const CONFIRMED: Pledge = {
  ...PENDING,
  id: "test-confirmed",
  referenceCode: "FSV-8888",
  status: "CONFIRMED",
  confirmation: {
    receivedTetri: "4550",
    bankDate: "2027-01-21",
    bankTransactionRef: "TEST-TX-1",
  },
};

let pledges: Pledge[];
let status: RoundStatus;
/** The queries of the list, and the confirmations with their keys. */
let listed: string[];
let sent: { id: unknown; key: string | null; body: unknown }[];

const server = setupServer(
  http.get(`${API}/programs`, () => HttpResponse.json([{ id: "test", title: "სატესტო პროგრამა" }])),
  http.get(`${API}/rounds`, () =>
    HttpResponse.json([
      { id: ROUND_ID, number: 2, status, fundraisingEndsAt: "2027-02-15" } as SchoolRoundDto,
    ]),
  ),
  http.get(`${API}/rounds/${ROUND_ID}/pledges`, ({ request }) => {
    const { search, searchParams } = new URL(request.url);
    listed.push(search);
    const code = searchParams.get("code");
    const items = pledges.filter((pledge) =>
      code ? pledge.referenceCode.includes(code) : pledge.status === searchParams.get("status"),
    );
    const from = Number(searchParams.get("cursor") ?? 0);
    const nextCursor = items.length > from + 2 ? String(from + 2) : null;
    return HttpResponse.json({ items: items.slice(from, from + 2), nextCursor });
  }),
  http.post(`${API}/pledges/:id/confirm`, async ({ params: { id }, request }) => {
    const body = (await request.json()) as { receivedTetri: string; bankDate: string };
    sent.push({ id, key: request.headers.get("Idempotency-Key"), body });
    pledges = pledges.map((pledge) =>
      pledge.id === id ? { ...CONFIRMED, id: pledge.id } : pledge,
    );
    const { receivedTetri, bankDate } = body;
    return HttpResponse.json({ pledgeId: id, receivedTetri, bankDate });
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  pledges = [PENDING, EXPIRED, CONFIRMED];
  status = "FUNDRAISING";
  listed = [];
  sent = [];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderPanel(role: SchoolRole = "SCHOOL_ACCOUNTANT", roundId = ROUND_ID) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryClientProvider client={client}>
        <SchoolRoleContext value={role}>
          <SchoolPledgesPanel roundId={roundId} />
        </SchoolRoleContext>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const table = (name: string) => screen.findByRole("table", { name });
const button = (name: string) => screen.getByRole("button", { name });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const confirmOf = ({ referenceCode }: Pledge) => text.confirmOf.replace("{code}", referenceCode);

async function openDialog(pledge = PENDING) {
  fireEvent.click(await screen.findByRole("button", { name: confirmOf(pledge) }));
  return within(screen.getByRole("alertdialog", { name: text.confirmTitle }));
}

function fillIn({ amount = "45,50", date = "2026-12-01", ref = "TEST-TX-9" } = {}) {
  type(text.receivedAmount, amount);
  type(text.bankDate, date);
  type(text.transactionRef, ref);
}

describe("the list", () => {
  it("begins with the pledges that wait", async () => {
    renderPanel();

    const rows = within(await table(text.lists.PENDING)).getAllByRole("row");

    expect(rows).toHaveLength(2);
    for (const part of ["FSV-7K3Q", "50,00\u00a0₾", "donor@example.com", "20 იანვარი"]) {
      expect(rows[1]?.textContent).toContain(part);
    }
    expect(rows[1]?.textContent).toContain("3 თებერვალი");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(text.title);
    expect(screen.getByText(rounds.statuses.FUNDRAISING)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "სატესტო პროგრამა, რაუნდი 2" }).getAttribute("href"),
    ).toBe("/school/rounds/test-round");
    expect(field(text.search).value).toBe("FSV-");
    expect(button(text.statuses.PENDING).ariaPressed).toBe("true");
  });

  it("shows what was received for the confirmed ones, without a button", async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: text.statuses.CONFIRMED }));

    const { textContent } = await table(text.lists.CONFIRMED);

    expect(textContent).toContain("მიღებულია 45,50\u00a0₾");
    expect(textContent).toContain("21 იანვარი");
    expect(textContent).toContain("TEST-TX-1");
    expect(screen.queryByRole("button", { name: confirmOf(CONFIRMED) })).toBeNull();
  });

  it("finds a code in every status, and a status ends the search", async () => {
    renderPanel();
    await table(text.lists.PENDING);

    type(text.search, "fsv-7k3");

    const found = await table(text.lists.found);
    expect(listed.at(-1)).toBe("?code=FSV-7K3");
    expect(found.textContent).toContain(text.statuses.PENDING);
    expect(found.textContent).toContain(text.statuses.EXPIRED);
    expect(within(found).getByRole("button", { name: confirmOf(EXPIRED) })).toBeTruthy();
    expect(button(text.statuses.PENDING).ariaPressed).toBe("false");

    fireEvent.click(button(text.statuses.EXPIRED));
    await table(text.lists.EXPIRED);
    expect(field(text.search).value).toBe("FSV-");
  });

  it("lets only the email break, so that the other columns stay in the window", async () => {
    renderPanel();
    await table(text.lists.PENDING);

    expect(screen.getByText(PENDING.referenceCode).className).toBe("whitespace-nowrap");
    const { classList } = screen.getByText(PENDING.donorEmail);
    expect([...classList].sort()).toEqual(["whitespace-normal", "wrap-anywhere"]);
    // As a list in a narrow window, every value may.
    expect(screen.getByText(PENDING.donorEmail).closest("td")?.className).toContain(
      "max-xl:wrap-anywhere",
    );
  });

  it("announces every list in one region that stays", async () => {
    renderPanel();
    await table(text.lists.PENDING);
    const region = screen.getByRole("status");
    expect(region.textContent).toBe(`${text.lists.PENDING}. ნაჩვენებია 1.`);

    type(text.search, "FSV-7K3");
    await table(text.lists.found);
    expect(region.textContent).toBe(`${text.lists.found}. ნაჩვენებია 2.`);

    type(text.search, "FSV-9999");
    await waitFor(() => expect(region.textContent).toBe(text.empty.found));
    expect(screen.getByRole("status")).toBe(region);
  });

  it("says that a code was not found", async () => {
    renderPanel();
    await table(text.lists.PENDING);

    type(text.search, "FSV-9999");

    expect(await screen.findByText(text.empty.found)).toBeTruthy();
  });

  it("loads the next page and moves the focus to its first pledge", async () => {
    pledges = [1, 2, 3].map((n) => ({ ...PENDING, id: `${n}`, referenceCode: `FSV-222${n + 1}` }));
    renderPanel();
    const showMore = await screen.findByRole("button", { name: panel.showMore });
    showMore.focus();

    fireEvent.click(showMore);

    const next = await screen.findByRole("button", { name: "დადასტურება: FSV-2224" });
    await waitFor(() => expect(document.activeElement).toBe(next));
  });

  it("offers no confirmation when the round does not take it", async () => {
    status = "CLOSED";
    renderPanel();

    await table(text.lists.PENDING);

    expect(screen.queryByRole("button", { name: confirmOf(PENDING) })).toBeNull();
  });

  it("asks for nothing and explains itself to the admin of the school", async () => {
    renderPanel("SCHOOL_ADMIN");

    expect(await screen.findByText(errors.FORBIDDEN)).toBeTruthy();
    expect(listed).toEqual([]);
  });

  it("says that the school has no such round", async () => {
    renderPanel(undefined, "test-other");

    expect(await screen.findByText(rounds.notFound)).toBeTruthy();
    expect(listed).toEqual([]);
  });
});

describe("the confirmation", () => {
  it("sends what the statement says and tells the result", async () => {
    renderPanel();
    const dialog = await openDialog();
    expect(field(text.receivedAmount).value).toBe("50,00");
    // On a phone the code and the promised amount are at the two ends of a line.
    const [code, promised] = [text.columns.code, text.promised].map(
      (name) => dialog.getByText(name).parentElement,
    );
    expect(code?.parentElement).toBe(promised?.parentElement);
    expect(promised?.className).toContain("last:text-right");

    fillIn();
    fireEvent.click(dialog.getByRole("button", { name: text.confirm }));

    const note = await screen.findByText("ჩარიცხვა დადასტურებულია: FSV-7K3Q, 45,50 ₾.");
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(sent).toEqual([
      {
        id: PENDING.id,
        key: expect.stringMatching(/^[\da-f-]{36}$/) as string,
        body: { receivedTetri: "4550", bankDate: "2026-12-01", bankTransactionRef: "TEST-TX-9" },
      },
    ]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(await screen.findByText(text.empty.PENDING)).toBeTruthy();
  });

  it("marks what is missing or wrong and sends nothing", async () => {
    renderPanel();
    const dialog = await openDialog();

    fillIn({ amount: "0", date: "2999-01-01", ref: " " });
    fireEvent.click(dialog.getByRole("button", { name: text.confirm }));

    expect(await dialog.findByText(text.receivedAmountInvalid)).toBeTruthy();
    expect(dialog.getByText(text.bankDateInvalid)).toBeTruthy();
    expect(dialog.getByText(text.transactionRefInvalid)).toBeTruthy();
    expect(document.activeElement).toBe(field(text.receivedAmount));
    expect(sent).toEqual([]);
  });

  it("explains a refusal, and a second try has the same key", async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post(`${API}/pledges/:id/confirm`, ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        const code = "BANK_TRANSACTION_ALREADY_CONFIRMED";
        return HttpResponse.json({ code }, { status: 409 });
      }),
    );
    renderPanel();
    const dialog = await openDialog();
    fillIn();

    fireEvent.click(dialog.getByRole("button", { name: text.confirm }));
    expect(await dialog.findByText(errors.BANK_TRANSACTION_ALREADY_CONFIRMED)).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: text.confirm }));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(await dialog.findByText(errors.BANK_TRANSACTION_ALREADY_CONFIRMED)).toBeTruthy();
    // With other data it is another request, so the first answer must not come back for it.
    type(text.transactionRef, "TEST-TX-10");
    fireEvent.click(dialog.getByRole("button", { name: text.confirm }));
    await waitFor(() => expect(keys).toHaveLength(3));

    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it.each([
    ["was lost", () => HttpResponse.error(), text.confirmUnanswered],
    ["is a refusal", () => new HttpResponse(null, { status: 403 }), text.confirmFailed],
  ])("says whether it may have been saved when the answer %s", async (_why, fail, why) => {
    server.use(http.post(`${API}/pledges/:id/confirm`, fail));
    renderPanel();
    const dialog = await openDialog();
    fillIn();

    fireEvent.click(dialog.getByRole("button", { name: text.confirm }));

    expect(await dialog.findByText(why)).toBeTruthy();
  });

  it("takes out a pledge that somebody else has confirmed, and says so", async () => {
    server.use(
      http.post(`${API}/pledges/:id/confirm`, () => {
        pledges = [EXPIRED, CONFIRMED];
        return HttpResponse.json({ code: "PLEDGE_NOT_CONFIRMABLE" }, { status: 409 });
      }),
    );
    renderPanel();
    const dialog = await openDialog();
    const requests = listed.length;
    fillIn();

    fireEvent.click(dialog.getByRole("button", { name: text.confirm }));

    const note = await screen.findByText(errors.PLEDGE_NOT_CONFIRMABLE);
    expect(note.closest("[aria-live=polite]")).toBe(document.activeElement);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(await screen.findByText(text.empty.PENDING)).toBeTruthy();
    await waitFor(() => expect(listed.length).toBeGreaterThan(requests));
  });

  it("starts anew with another key when it is opened again", async () => {
    renderPanel();
    const dialog = await openDialog();
    fillIn();
    fireEvent.click(dialog.getByRole("button", { name: panel.back }));

    await openDialog();

    expect(field(text.receivedAmount).value).toBe("50,00");
    expect(field(text.bankDate).value).toBe("");
    expect(field(text.transactionRef).value).toBe("");
  });
});
