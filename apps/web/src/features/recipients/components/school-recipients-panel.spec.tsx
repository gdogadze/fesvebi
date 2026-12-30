// @vitest-environment jsdom
import type { RecipientDetailDtoOutput } from "@fesvebi/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import messages from "../../../../messages/ka.json";
import { SchoolRecipientsPanel } from "./school-recipients-panel";

const { recipients: text, errors, panel } = messages;
const API = `${location.origin}/api/v1/school/recipients`;
const VERIFIED: RecipientDetailDtoOutput = {
  id: "test-verified",
  type: "SCHOOL",
  legalName: "სატესტო სკოლა",
  identificationCode: "000000000",
  accountHolder: "სატესტო მფლობელი",
  // Made up: no bank has the code XX.
  iban: "GE57XX0000000000001234",
  bankName: "სატესტო ბანკი",
  treasuryCode: "000000002",
  paymentPurposeTemplate: "შემოწირულობა {code}",
  revision: 1,
  verifiedAt: "2027-01-10T10:00:00.000Z",
};

let stored: RecipientDetailDtoOutput[];
/** The bodies of the requests that reached the API. */
let sent: { id?: string; body: object }[];

const server = setupServer(
  http.get(API, () => HttpResponse.json(stored)),
  http.post(API, async ({ request }) => {
    const body = (await request.json()) as RecipientDetailDtoOutput;
    sent.push({ body });
    return HttpResponse.json(
      { ...body, id: "test-new", revision: 1, verifiedAt: null },
      { status: 201 },
    );
  }),
  http.patch(`${API}/:id`, async ({ params, request }) => {
    const body = (await request.json()) as RecipientDetailDtoOutput;
    sent.push({ id: String(params.id), body });
    const isChanged = body.bankName !== VERIFIED.bankName;
    return HttpResponse.json({
      ...VERIFIED,
      ...body,
      ...(isChanged && { revision: 2, verifiedAt: null }),
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  stored = [];
  sent = [];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <QueryClientProvider client={client}>
        <SchoolRecipientsPanel />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const editButton = () => button(text.editOf.replace("{name}", VERIFIED.legalName));

function descriptionOf(element: HTMLElement): string {
  const ids = element.getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent).join("");
}

async function openNew() {
  fireEvent.click(await screen.findByRole("button", { name: text.add }));
  return screen.getByRole("heading", { name: text.addTitle });
}

async function openVerified() {
  stored = [VERIFIED];
  renderPanel();
  await screen.findByRole("heading", { name: VERIFIED.legalName });
  fireEvent.click(editButton());
  return screen.getByRole("heading", { name: text.editTitle });
}

function fillIn() {
  type(text.type, "PARTNER");
  type(text.legalName, " სატესტო პარტნიორი ");
  type(text.identificationCode, "000000001");
  type(text.accountHolder, "სატესტო პარტნიორი");
  type(text.iban, "ge57 xx00 0000 0000 0012 34");
  type(text.bankName, "სატესტო ბანკი");
}

describe("the list", () => {
  it("shows the details in full, and only verified ones in green", async () => {
    const unverified = {
      ...VERIFIED,
      id: "test-2",
      legalName: "სატესტო პარტნიორი",
      verifiedAt: null,
    };
    stored = [VERIFIED, unverified];
    renderPanel();

    await screen.findByRole("heading", { name: VERIFIED.legalName });

    expect(screen.getAllByText("GE57 XX00 0000 0000 0012 34")).toHaveLength(2);
    expect(screen.getAllByText(text.verified)).toHaveLength(1);
    expect(screen.getByText(text.verified).className).toContain("text-confirmed");
    expect(screen.getAllByText(text.unverified)).toHaveLength(1);
    expect(screen.getByText(text.unverified).className).not.toContain("confirmed");
  });

  it("offers to load again", async () => {
    server.use(http.get(API, () => HttpResponse.json({ code: "FORBIDDEN" }, { status: 403 })));
    renderPanel();
    const retry = await screen.findByRole("button", { name: panel.retry });
    expect(screen.getByText(errors.FORBIDDEN)).toBeTruthy();
    server.resetHandlers();

    fireEvent.click(retry);

    expect(await screen.findByText(text.empty)).toBeTruthy();
  });
});

describe("new details", () => {
  it("are saved without spaces in the account and wait for the operator", async () => {
    renderPanel();
    const heading = await openNew();
    expect(document.activeElement).toBe(heading);
    expect(screen.queryByText(text.editWarning)).toBeNull();
    expect(field(text.paymentPurposeTemplate).value).toBe("{code}");
    expect(descriptionOf(field(text.paymentPurposeTemplate))).toBe(text.paymentPurposeTemplateHint);
    fillIn();

    fireEvent.click(button(text.save));

    const note = await screen.findByText(text.saved);
    expect(document.activeElement?.contains(note)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
    expect(sent).toEqual([
      {
        body: {
          type: "PARTNER",
          legalName: "სატესტო პარტნიორი",
          identificationCode: "000000001",
          accountHolder: "სატესტო პარტნიორი",
          iban: "GE57XX0000000000001234",
          bankName: "სატესტო ბანკი",
          treasuryCode: null,
          paymentPurposeTemplate: "{code}",
        },
      },
    ]);
    expect(screen.getByRole("heading", { name: "სატესტო პარტნიორი" })).toBeTruthy();
    expect(screen.getByText(text.unverified)).toBeTruthy();
  });

  it("explain every wrong field in Georgian and are not sent", async () => {
    renderPanel();
    await openNew();
    type(text.iban, "GE58XX0000000000001234");
    type(text.treasuryCode, "კოდი");
    type(text.paymentPurposeTemplate, "შემოწირულობა");

    fireEvent.click(button(text.save));

    await screen.findByText(text.invalid.iban);
    for (const [name, message] of Object.entries(text.invalid)) {
      const input = field(text[name as keyof typeof text.invalid]);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(descriptionOf(input)).toBe(message);
    }
    expect(document.activeElement).toBe(field(text.legalName));
    expect(sent).toEqual([]);
  });

  it.each([
    ["a suspended school", 403, "SCHOOL_SUSPENDED", errors.SCHOOL_SUSPENDED],
    ["an unknown error", 500, "INTERNAL_SERVER_ERROR", text.saveFailed],
  ])("stay in the form after %s", async (_name, status, code, message) => {
    server.use(http.post(API, () => HttpResponse.json({ code }, { status })));
    renderPanel();
    await openNew();
    fillIn();

    fireEvent.click(button(text.save));

    const note = await screen.findByText(message);
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(field(text.identificationCode).value).toBe("000000001");
  });
});

describe("a change", () => {
  it("warns that it takes the verification away, and does", async () => {
    await openVerified();
    expect(screen.getByText(text.editWarning)).toBeTruthy();
    expect(field(text.iban).value).toBe("GE57 XX00 0000 0000 0012 34");
    type(text.bankName, "სხვა ბანკი");
    type(text.treasuryCode, " ");

    fireEvent.click(button(text.save));

    await screen.findByText(text.saved);
    expect(sent).toMatchObject([
      {
        id: VERIFIED.id,
        body: { iban: VERIFIED.iban, bankName: "სხვა ბანკი", treasuryCode: null },
      },
    ]);
    expect(screen.getByText(text.unverified)).toBeTruthy();
    expect(screen.queryByText(text.verified)).toBeNull();
    expect(screen.getByText("სხვა ბანკი")).toBeTruthy();
  });

  it("without any difference keeps the verification and says so", async () => {
    await openVerified();

    fireEvent.click(button(text.save));

    expect(await screen.findByText(text.unchanged)).toBeTruthy();
    expect(screen.getByText(text.verified)).toBeTruthy();
  });

  it("can be given up, and the focus returns to its button", async () => {
    await openVerified();
    type(text.bankName, "სხვა ბანკი");

    fireEvent.click(button(panel.back));

    await waitFor(() => expect(document.activeElement).toBe(editButton()));
    expect(screen.getByText(VERIFIED.bankName)).toBeTruthy();
    expect(sent).toEqual([]);
  });
});
