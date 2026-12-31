// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { lastDayCodec } from "@fesvebi/shared/day";
import { type PublicRound, publicRoundSchema } from "@fesvebi/shared/rounds/public-round";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { sessionStoreClosed } from "@/features/auth/session-store-closed";

const { donate: text, errors } = messages;
const { instructions } = text;
const NAME = text.publicName.replace(/<\/?optional>/g, "");
const EMAIL = "donor@example.com";
const STATUS_URL = "http://localhost:3000/pledges/FSV-7K3Q?t=test-token";
const YEAR = new Date().getFullYear() + 1;

const round = publicRoundSchema.parse({
  id: "testround",
  number: 2,
  status: "FUNDRAISING",
  statusReason: null,
  goalTetri: "1234500",
  confirmedTetri: "0",
  minScholarshipNetTetri: "50000",
  selectionCriteria: "TEST-CRITERIA",
  eligibleGroup: "TEST-GROUP",
  allocationRule: "TEST-ALLOCATION",
  taxNote: "TEST-TAX",
  refundPolicy: "TEST-REFUND",
  feePolicy: "TEST-FEE",
  fundraisingStartsAt: `${YEAR}-01-15`,
  fundraisingEndsAt: `${YEAR}-02-15`,
  disbursementDeadline: `${YEAR}-03-15`,
  carryoverDeadline: `${YEAR}-09-01`,
  program: { title: "სატესტო პროგრამა", description: "სატესტო აღწერა" },
  school: { name: "სატესტო სკოლა", slug: "test-school", suspended: false },
  recipient: { legalName: "სატესტო მიმღები", type: "PARTNER" },
  disburser: { legalName: "სატესტო გამცემი", type: "PARTNER" },
  recipientVerified: true,
  pledgeAllowed: true,
  termsLocked: false,
});

const created = {
  referenceCode: "FSV-7K3Q",
  statusUrl: STATUS_URL,
  amountTetri: "123450",
  expiresAt: `${YEAR}-02-03T12:00:00.000Z`,
  transferInstructions: {
    accountHolder: "TEST-HOLDER",
    iban: "GE57XX0000000000001234",
    bankName: "TEST-BANK",
    treasuryCode: null as string | null,
    purpose: "შემოწირულობა FSV-7K3Q",
  },
};

interface Sent {
  token: string | null;
  key: string | null;
  body: unknown;
}
let sent: Sent[];

const answer = (respond: () => Response) =>
  http.post(`${location.origin}/api/v1/rounds/testround/pledges`, async ({ request }) => {
    sent.push({
      token: request.headers.get("X-Turnstile-Token"),
      key: request.headers.get("Idempotency-Key"),
      body: await request.json(),
    });
    return respond();
  });
const refuse = (code: string, status = 409) =>
  answer(() => HttpResponse.json({ code }, { status }));
const session = (body: object | null) =>
  http.get(`${location.origin}/api/auth/get-session`, () => HttpResponse.json(body));

const server = setupServer(
  session(null),
  answer(() => HttpResponse.json(created, { status: 201 })),
);

/** Cloudflare's script. It gives a new token on start and after every reset. */
let tokens: number;
let giveToken: () => void;
const turnstileApi = {
  render: (_container: HTMLElement, options: Turnstile.RenderParameters) => {
    giveToken = () => {
      tokens += 1;
      options.callback?.(`token-${tokens}`);
    };
    return "widget";
  },
  reset: () => void setTimeout(() => giveToken()),
  remove: () => {},
};

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  sent = [];
  tokens = 0;
  vi.resetModules();
  vi.stubGlobal("turnstile", turnstileApi);
});

afterEach(() => {
  cleanup();
  document.querySelectorAll("script").forEach((script) => script.remove());
  server.resetHandlers();
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await sessionStoreClosed();
  server.close();
});

async function renderPanel(overrides: Partial<PublicRound> = {}) {
  // next/script and the auth client keep state in their modules, so every test gets fresh ones.
  const { DonatePanel } = await import("./donate-panel");
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <DonatePanel round={{ ...round, ...overrides }} />
    </NextIntlClientProvider>,
  );
  await act(async () => {
    document.querySelector('script[src*="cloudflare"]')?.dispatchEvent(new Event("load"));
    await Promise.resolve();
  });
  if (document.querySelector("form")) act(() => giveToken());
}

const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: text.submit }));
const descriptionOf = (element: HTMLElement) =>
  document.getElementById(element.getAttribute("aria-describedby") ?? "")?.textContent;
const instructionsTitle = () => screen.findByRole("heading", { name: instructions.title });
function fillIn(amount = "1 234,50") {
  type(text.amount, amount);
  type(text.email, EMAIL);
}
async function openInstructions(change: Partial<typeof created> = {}) {
  server.use(answer(() => HttpResponse.json({ ...created, ...change }, { status: 201 })));
  await renderPanel();
  fillIn();
  send();
  return instructionsTitle();
}

describe("the form", () => {
  it("shows the recipient, the bank fee, the terms and the public name before anything is sent", async () => {
    await renderPanel();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(text.title);
    expect(screen.getByText("სატესტო მიმღები")).toBeTruthy();
    expect(screen.getByText("პარტნიორი ორგანიზაცია. სატესტო პროგრამა, რაუნდი 2")).toBeTruthy();
    expect(screen.getByText(text.bankFee)).toBeTruthy();
    expect(screen.getByRole("link", { name: "რაუნდის პირობები" }).getAttribute("href")).toBe(
      "/rounds/testround",
    );
    expect(field(NAME).value).toBe("");
    expect(descriptionOf(field(NAME))).toBe(text.publicNameHint);
    expect(descriptionOf(field(text.amount))).toBe(text.amountHint);
    expect(descriptionOf(field(text.email))).toBe(text.emailHint);
  });

  it("sends tetri, an anonymous donor by default, a token and an idempotency key", async () => {
    await renderPanel();
    fillIn();

    send();

    await instructionsTitle();
    expect(sent).toEqual([
      {
        token: "token-1",
        key: expect.stringMatching(/^[\da-f-]{36}$/) as string,
        body: { amountTetri: "123450", donorEmail: EMAIL, publicName: null },
      },
    ]);
  });

  it("sends the public name when there is one", async () => {
    await renderPanel();
    fillIn();
    type(NAME, " TEST-NAME ");

    send();

    await instructionsTitle();
    expect(sent[0]?.body).toMatchObject({ publicName: "TEST-NAME" });
  });

  it("ties an error to every invalid field and sends nothing", async () => {
    await renderPanel();
    type(text.amount, "0");
    type(text.email, "not-an-email");

    send();

    expect(await screen.findAllByRole("alert")).toHaveLength(2);
    expect(descriptionOf(field(text.amount))).toBe(text.amountInvalid);
    expect(descriptionOf(field(text.email))).toBe(text.emailInvalid);
    expect(document.activeElement).toBe(field(text.amount));
    expect(sent).toEqual([]);
  });

  it("fills in the email of a signed-in donor", async () => {
    server.use(session({ user: { email: "account@example.com" }, session: { id: "test" } }));
    await renderPanel();

    await vi.waitFor(() => expect(field(text.email).value).toBe("account@example.com"));
  });

  it("repeats a failed request with the same key, and changed data with a new one", async () => {
    server.use(answer(() => HttpResponse.error()));
    await renderPanel();
    fillIn();

    send();
    const note = await screen.findByText(text.failed);
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    send();
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    await screen.findByText(text.failed);
    type(text.amount, "20");
    server.resetHandlers();
    send();

    await instructionsTitle();
    const [first, second, third] = sent;
    expect(second?.key).toBe(first?.key);
    expect(third?.key).not.toBe(first?.key);
    expect(sent.map(({ token }) => token)).toEqual(["token-1", "token-2", "token-3"]);
  });

  it("stays open after a failed security check", async () => {
    server.use(refuse("TURNSTILE_FAILED", 403));
    await renderPanel();
    fillIn();

    send();

    expect(await screen.findByText(errors.TURNSTILE_FAILED)).toBeTruthy();
    expect(field(text.email).value).toBe(EMAIL);
  });
});

describe("a round that takes no pledges", () => {
  it.each([
    [false, errors.ROUND_NOT_ACCEPTING_PLEDGES],
    [true, errors.SCHOOL_SUSPENDED],
  ])("has no form (suspended school: %s)", async (suspended, reason) => {
    await renderPanel({ pledgeAllowed: false, school: { ...round.school, suspended } });

    expect(screen.getByText(reason)).toBeTruthy();
    expect(document.querySelector("form")).toBeNull();
    expect(screen.getByRole("link", { name: text.openRound }).getAttribute("href")).toBe(
      "/rounds/testround",
    );
  });

  it("says when it waits for the bank details to be verified", async () => {
    await renderPanel({ pledgeAllowed: false, recipientVerified: false });

    expect(screen.getByText(errors.RECIPIENT_NOT_VERIFIED)).toBeTruthy();
    expect(document.querySelector("form")).toBeNull();
  });

  it("does not blame the bank details when the fundraising is over", async () => {
    await renderPanel({ status: "DISBURSING", pledgeAllowed: false, recipientVerified: false });

    expect(screen.getByText(errors.ROUND_NOT_ACCEPTING_PLEDGES)).toBeTruthy();
  });

  it.each([
    "ROUND_NOT_ACCEPTING_PLEDGES",
    "RECIPIENT_NOT_VERIFIED",
    "SCHOOL_SUSPENDED",
    "ROUND_NOT_FOUND",
  ] as const)("takes the form away when the API answers %s", async (code) => {
    server.use(refuse(code));
    await renderPanel();
    fillIn();

    send();

    expect(await screen.findByText(errors[code])).toBeTruthy();
    expect(document.querySelector("form")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: text.closedTitle }));
  });
});

describe("the instructions", () => {
  const rows = () =>
    within(screen.getByRole("region", { name: instructions.details })).getAllByRole("listitem");

  it("take the place of the form and show what to enter in the bank", async () => {
    const heading = await openInstructions();

    expect(document.activeElement).toBe(heading);
    expect(document.querySelector("form")).toBeNull();
    const shown = rows().map((row) => row.textContent);
    expect(shown).toEqual([
      `${instructions.purpose}შემოწირულობა FSV-7K3Q${instructions.codeNeeded}`,
      `${instructions.amount}1234,50\u00a0₾`,
      `${instructions.accountHolder}TEST-HOLDER`,
      `${instructions.iban}GE57 XX00 0000 0000 0012 34`,
      `${instructions.bankName}TEST-BANK`,
    ]);
    // The code stays on one line.
    expect(screen.getByText("FSV-7K3Q").className).toBe("whitespace-nowrap");
    expect(screen.getByRole("link", { name: instructions.status }).getAttribute("href")).toBe(
      STATUS_URL,
    );
    expect(screen.getByText(`${YEAR} წლის 3 თებერვლამდე`).parentElement?.textContent).toContain(
      "კოდს ვადა გაუვა",
    );
  });

  it("show the treasury code when there is one", async () => {
    const transferInstructions = { ...created.transferInstructions, treasuryCode: "222222222" };
    await openInstructions({ transferInstructions });

    expect(rows().at(-1)?.textContent).toBe(`${instructions.treasuryCode}222222222`);
  });

  it("name the end of the fundraising when it comes before the pledge expires", async () => {
    await openInstructions({
      expiresAt: lastDayCodec.decode(`${YEAR}-02-24`).toISOString(),
    });

    expect(screen.getByText(`${YEAR} წლის 15 თებერვლამდე`).parentElement?.textContent).toContain(
      "შეგროვება სრულდება",
    );
  });

  it("copy the plain value and say so", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await openInstructions();
    const copy = (name: string) =>
      fireEvent.click(screen.getByRole("button", { name: `დააკოპირე: ${name}` }));

    copy(instructions.purpose);
    const status = await screen.findByText(`დაკოპირდა: ${instructions.purpose}.`);
    expect(status.getAttribute("aria-live")).toBe("polite");
    copy(instructions.amount);
    copy(instructions.iban);
    await screen.findByText(`დაკოპირდა: ${instructions.iban}.`);

    expect(writeText.mock.calls).toEqual([
      ["შემოწირულობა FSV-7K3Q"],
      ["1234.50"],
      ["GE57XX0000000000001234"],
    ]);
  });

  it("say so again when the same row is copied twice", async () => {
    let finish = () => {};
    const writeText = () => new Promise<void>((resolve) => (finish = resolve));
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await openInstructions();
    const copy = async () => {
      fireEvent.click(screen.getByRole("button", { name: `დააკოპირე: ${instructions.iban}` }));
      await act(() => Promise.resolve());
    };
    const copied = `დაკოპირდა: ${instructions.iban}.`;

    await copy();
    finish();
    const status = await screen.findByText(copied);
    await copy();
    expect(status.textContent).toBe("");
    finish();

    await vi.waitFor(() => expect(status.textContent).toBe(copied));
  });

  it("say when the browser does not copy", async () => {
    vi.stubGlobal("navigator", {});
    await openInstructions();

    fireEvent.click(screen.getByRole("button", { name: `დააკოპირე: ${instructions.iban}` }));

    expect(await screen.findByText(/^ვერ დაკოპირდა: IBAN/)).toBeTruthy();
  });
});
