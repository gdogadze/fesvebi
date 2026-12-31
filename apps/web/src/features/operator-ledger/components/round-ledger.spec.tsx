// @vitest-environment jsdom
import type {
  LedgerEntryPageDtoItemsItem,
  OperatorRoundPageDtoItemsItem,
} from "@fesvebi/api-client";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import messages from "../../../../messages/ka.json";
import { RoundLedger } from "./round-ledger";

type Entry = LedgerEntryPageDtoItemsItem;

const { operatorLedger: text, errors, panel } = messages;
const API = `${location.origin}/api/v1/operator`;
const DONATION: Entry = {
  id: "test-donation",
  type: "DONATION_CONFIRMED",
  origin: "NEW",
  amountTetri: "5000",
  correctedTetri: "5000",
  occurredAt: "2027-01-20T20:00:00.000Z",
  recordedAt: "2027-01-22T10:00:00.000Z",
  note: null,
  relatedEntryId: null,
  referenceCode: "FSV-7K3Q",
};
const FEE: Entry = {
  ...DONATION,
  id: "test-fee",
  type: "FEE",
  amountTetri: "-100",
  correctedTetri: "-100",
  referenceCode: null,
};
const CORRECTION: Entry = {
  ...DONATION,
  id: "test-correction",
  type: "CORRECTION",
  amountTetri: "-450",
  correctedTetri: "-450",
  note: "სატესტო მიზეზი",
  relatedEntryId: DONATION.id,
};
const CORRECT_DONATION = "შესწორება: დონაცია FSV-7K3Q, 21 იანვარი, 2027, 50,00 ₾";

let entries: Entry[];
let sent: { id: unknown; key: string | null; body: unknown }[];

const server = setupServer(
  http.get(`${API}/rounds/test-round/ledger`, ({ request }) => {
    const from = Number(new URL(request.url).searchParams.get("cursor") ?? 0);
    const nextCursor = entries.length > from + 2 ? String(from + 2) : null;
    return HttpResponse.json({ items: entries.slice(from, from + 2), nextCursor });
  }),
  http.post(`${API}/ledger/:id/corrections`, async ({ params: { id }, request }) => {
    const body = (await request.json()) as { amountTetri: string };
    sent.push({ id, key: request.headers.get("Idempotency-Key"), body });
    entries = [CORRECTION, { ...DONATION, correctedTetri: "4550" }];
    const { amountTetri } = body;
    return HttpResponse.json(
      { id: CORRECTION.id, relatedEntryId: id, amountTetri },
      { status: 201 },
    );
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  entries = [DONATION];
  sent = [];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderLedger(status: RoundStatus = "FUNDRAISING") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const round = {
    id: "test-round",
    number: 2,
    status,
    program: { title: "სატესტო პროგრამა" },
  } as OperatorRoundPageDtoItemsItem;
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryClientProvider client={client}>
        <RoundLedger round={round} onClose={() => {}} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const table = () => screen.findByRole("table", { name: text.title });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const corrections = () => screen.queryAllByRole("button", { name: /^შესწორება: / });
/** The text of the page has non-breaking spaces. */
const plain = (element: Element | undefined) => element?.textContent.replaceAll("\u00a0", " ");

async function openDialog() {
  fireEvent.click(await screen.findByRole("button", { name: /^შესწორება: / }));
  return within(screen.getByRole("alertdialog", { name: text.correctTitle }));
}

function fillIn({ amount = "-4,50", reason = "სატესტო მიზეზი" } = {}) {
  fireEvent.change(field(text.amount), { target: { value: amount } });
  fireEvent.change(field(text.reason), { target: { value: reason } });
}

describe("the entries", () => {
  it("show what was written, what it is worth now and why it was corrected", async () => {
    entries = [CORRECTION, { ...DONATION, correctedTetri: "4550" }];
    renderLedger();

    const [, correction, donation] = within(await table()).getAllByRole("row");

    for (const part of [text.types.CORRECTION, "FSV-7K3Q", "-4,50 ₾", "სატესტო მიზეზი"]) {
      expect(plain(correction)).toContain(part);
    }
    expect(plain(correction)).toContain("ასწორებს: დონაცია, 21 იანვარი, 2027");
    const day = [...(correction?.querySelectorAll(".whitespace-nowrap") ?? [])].map(plain);
    expect(day).toContain("21 იანვარი, 2027");
    for (const part of ["50,00 ₾", text.origins.NEW, "შესწორების შემდეგ 45,50 ₾"]) {
      expect(plain(donation)).toContain(part);
    }
  });

  it("offer a correction only for an original that still counts", async () => {
    entries = [CORRECTION, DONATION];
    renderLedger();
    await table();
    expect(corrections().map(({ ariaLabel }) => ariaLabel?.replaceAll("\u00a0", " "))).toEqual([
      CORRECT_DONATION,
    ]);
    cleanup();

    entries = [CORRECTION, { ...DONATION, correctedTetri: "0" }];
    renderLedger();
    await table();
    expect(corrections()).toEqual([]);
  });

  it("offer no correction in a closed round", async () => {
    renderLedger("CLOSED");

    await table();

    expect(corrections()).toEqual([]);
  });

  it("load page by page", async () => {
    entries = ["1", "2", "3"].map((id) => ({ ...FEE, id }));
    renderLedger();
    fireEvent.click(await screen.findByRole("button", { name: panel.showMore }));

    await waitFor(() => expect(corrections()).toHaveLength(3));
  });
});

describe("the correction", () => {
  it("sends a signed amount and a reason, and tells the result", async () => {
    renderLedger();
    const dialog = await openDialog();
    expect(dialog.getByText(text.irreversible)).toBeTruthy();
    expect(dialog.getByText(text.reversal)).toBeTruthy();

    fillIn();
    fireEvent.click(dialog.getByRole("button", { name: text.correct }));

    const note = await screen.findByText("შესწორება ჩაწერილია: -4,50 ₾.");
    expect(note.closest("[aria-live=polite]")).toBe(document.activeElement);
    expect(sent).toEqual([
      {
        id: DONATION.id,
        key: expect.stringMatching(/^[\da-f-]{36}$/) as string,
        body: { amountTetri: "-450", correctedTetri: "5000", reason: "სატესტო მიზეზი" },
      },
    ]);
    // The row stays, but its dialog is gone.
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(await screen.findByText(/შესწორების შემდეგ/)).toBeTruthy();
  });

  it.each(["", "0", "-", "1,000"])("refuses the amount %j and an empty reason", async (amount) => {
    renderLedger();
    const dialog = await openDialog();

    fillIn({ amount, reason: " " });
    fireEvent.click(dialog.getByRole("button", { name: text.correct }));

    expect(await dialog.findByText(text.amountInvalid)).toBeTruthy();
    expect(dialog.getByText(text.reasonMissing)).toBeTruthy();
    expect(document.activeElement).toBe(field(text.amount));
    expect(sent).toEqual([]);
  });

  it("explains the sign of an expense", async () => {
    entries = [FEE];
    renderLedger();

    const dialog = await openDialog();

    expect(dialog.getByText(text.expenseHint)).toBeTruthy();
    expect(dialog.queryByText(text.reversal)).toBeNull();
  });

  it("explains a refusal, and only a second try with the same data has the same key", async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post(`${API}/ledger/:id/corrections`, ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        return HttpResponse.json({ code: "LEDGER_NEGATIVE_BALANCE" }, { status: 409 });
      }),
    );
    renderLedger();
    const send = async (attempts: number) => {
      fireEvent.click(screen.getByRole("button", { name: text.correct }));
      await waitFor(() => expect(keys).toHaveLength(attempts));
      expect(await screen.findByText(errors.LEDGER_NEGATIVE_BALANCE)).toBeTruthy();
    };
    await openDialog();
    fillIn();
    await send(1);
    await send(2);
    fillIn({ amount: "-5" });
    await send(3);
    fireEvent.click(screen.getByRole("button", { name: panel.back }));
    await openDialog();
    expect(field(text.amount).value).toBe("");
    fillIn();
    await send(4);

    expect(keys[1]).toBe(keys[0]);
    expect(new Set(keys).size).toBe(3);
  });

  it.each([
    ["the answer was lost", () => HttpResponse.error(), text.correctUnanswered],
    [
      "a proxy answered for the API",
      () => new HttpResponse(null, { status: 502 }),
      text.correctUnanswered,
    ],
    [
      "somebody else was faster",
      () => HttpResponse.json({ code: "LEDGER_ENTRY_CHANGED" }, { status: 409 }),
      errors.LEDGER_ENTRY_CHANGED,
    ],
  ])("shows the new amount when %s, and repeats the request with it", async (_why, fail, why) => {
    const requests: { key: string | null; body: unknown }[] = [];
    server.use(
      http.post(`${API}/ledger/:id/corrections`, async ({ request }) => {
        requests.push({ key: request.headers.get("Idempotency-Key"), body: await request.json() });
        entries = [CORRECTION, { ...DONATION, correctedTetri: "4550" }];
        return fail();
      }),
    );
    renderLedger();
    const dialog = await openDialog();
    fillIn();

    fireEvent.click(dialog.getByRole("button", { name: text.correct }));
    expect(await dialog.findByText(why)).toBeTruthy();
    expect(await dialog.findByText("45,50 ₾")).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: text.correct }));
    await waitFor(() => expect(requests).toHaveLength(2));

    const [first, second] = requests;
    expect(first?.body).toMatchObject({ amountTetri: "-450", correctedTetri: "5000" });
    expect(second?.body).toMatchObject({ amountTetri: "-450", correctedTetri: "4550" });
    // The API recognises a correction that it has already written by the key.
    expect(second?.key).toBe(first?.key);
  });

  it("says that a refused correction was not written", async () => {
    server.use(
      http.post(`${API}/ledger/:id/corrections`, () => new HttpResponse(null, { status: 403 })),
    );
    renderLedger();
    const dialog = await openDialog();
    fillIn();

    fireEvent.click(dialog.getByRole("button", { name: text.correct }));

    expect(await dialog.findByText(text.correctFailed)).toBeTruthy();
  });

  it.each([
    [
      "was taken back meanwhile",
      () => HttpResponse.json({ code: "LEDGER_ENTRY_REVERSED" }, { status: 409 }),
    ],
    ["was taken back by a request whose answer was lost", () => HttpResponse.error()],
  ])("closes the dialog of an entry that %s, and says so", async (_why, fail) => {
    server.use(
      http.post(`${API}/ledger/:id/corrections`, () => {
        entries = [CORRECTION, { ...DONATION, correctedTetri: "0" }];
        return fail();
      }),
    );
    renderLedger();
    const dialog = await openDialog();
    fillIn();

    fireEvent.click(dialog.getByRole("button", { name: text.correct }));

    const note = await screen.findByText(errors.LEDGER_ENTRY_REVERSED);
    expect(note.closest("[aria-live=polite]")).toBe(document.activeElement);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await waitFor(() => expect(corrections()).toEqual([]));
  });

  it("leaves the dialog of another entry open when the lost answer was a full reversal", async () => {
    entries = [FEE, DONATION];
    let answerList = () => {};
    server.use(
      http.post(`${API}/ledger/:id/corrections`, () => {
        entries = [FEE, { ...DONATION, correctedTetri: "0" }];
        server.use(
          http.get(`${API}/rounds/test-round/ledger`, async () => {
            await new Promise<void>((resolve) => (answerList = resolve));
            return HttpResponse.json({ items: entries, nextCursor: null });
          }),
        );
        return HttpResponse.error();
      }),
    );
    renderLedger();
    await table();
    fireEvent.click(corrections()[1] as HTMLElement);
    fillIn();
    fireEvent.click(screen.getByRole("button", { name: text.correct }));
    await screen.findByText(text.correctUnanswered);
    fireEvent.click(screen.getByRole("button", { name: panel.back }));
    fireEvent.click(corrections()[0] as HTMLElement);
    fillIn({ amount: "1" });
    field(text.reason).focus();

    answerList();

    expect(await screen.findByText(errors.LEDGER_ENTRY_REVERSED)).toBeTruthy();
    expect(field(text.amount).value).toBe("1");
    expect(document.activeElement).toBe(field(text.reason));
  });
});
