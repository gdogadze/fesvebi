// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../messages/ka.json";
import PledgePage, { generateMetadata } from "./page";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: (namespace: "pledgeStatus") =>
      Promise.resolve(createTranslator({ locale: "ka", messages, namespace })),
  };
});

const { pledgeStatus: text, donate } = messages;
const API = "http://api.example";
const CODE = "FSV-7K3Q";
const IBAN = "GE57 XX00 0000 0000 0012 34";
const pledge = {
  referenceCode: CODE,
  status: "PENDING",
  amountTetri: "5000",
  createdAt: "2027-01-20T12:00:00.000Z",
  expiresAt: "2027-02-03T12:00:00.000Z",
  round: {
    id: "testround",
    number: 2,
    program: { title: "სატესტო პროგრამა" },
    fundraisingEndsAt: "2027-02-15",
    recipient: { legalName: "სატესტო მიმღები", type: "SCHOOL" },
  },
  school: { name: "სატესტო სკოლა", slug: "test-school" },
  confirmation: null,
  transferInstructions: {
    accountHolder: "TEST-HOLDER",
    iban: "GE57XX0000000000001234",
    bankName: "TEST-BANK",
    treasuryCode: null,
    purpose: `შემოწირულობა ${CODE}`,
  },
  transferBlock: null,
};

const server = setupServer();
let requested: string[];
const answer = (body: object, status = 200) =>
  server.use(
    http.get(`${API}/api/v1/pledges/:code`, ({ request }) => {
      requested.push(request.url);
      return HttpResponse.json(body, { status });
    }),
  );

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  requested = [];
  vi.stubEnv("API_INTERNAL_URL", API);
  // The year of the test data. Only the clock is fake, not the timers.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-21T08:00:00.000Z") });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

afterAll(() => server.close());

const pageOf = (code = CODE, t: string | string[] | undefined = "test-token") =>
  PledgePage({ params: Promise.resolve({ code }), searchParams: Promise.resolve({ t }) });
async function open(change: object = {}) {
  answer({ ...pledge, ...change });
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      {await pageOf()}
    </NextIntlClientProvider>,
  );
}
const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };
const steps = () => screen.getAllByRole("listitem").map(({ textContent }) => textContent);
const hasTitle = (name: string) =>
  expect(screen.getByRole("heading", { level: 1, name })).toBeTruthy();
const instructionsButton = () => screen.queryByRole("button", { name: text.instructions });

it("shows a pending pledge with its deadline", async () => {
  await open();

  expect(requested).toEqual([`${API}/api/v1/pledges/${CODE}?t=test-token`]);
  hasTitle(text.titles.PENDING);
  expect(screen.getByText(`კოდი ${CODE}`)).toBeTruthy();
  expect(screen.getByText("50,00 ₾").parentElement?.textContent).toBe(
    "50,00\u00a0₾, სატესტო სკოლა, რაუნდი 2",
  );
  expect(screen.getByRole("link", { name: "რაუნდი 2" }).getAttribute("href")).toBe(
    "/rounds/testround",
  );
  expect(steps()).toEqual([
    `${text.steps.created}20 იანვარი, 2027`,
    `${text.steps.transfer}3 თებერვლამდე, დანიშნულებაში კოდით`,
    text.steps.confirmation + text.steps.confirmationText,
  ]);
  expect(document.querySelector('[class*="confirmed"]')).toBeNull();
});

it("names the end of the fundraising when it comes before the pledge expires", async () => {
  await open({ round: { ...pledge.round, fundraisingEndsAt: "2027-01-31" } });

  expect(steps()[1]).toContain("31 იანვრამდე");
});

it("opens the instructions, which lead back to the status", async () => {
  await open();

  fireEvent.click(instructionsButton() as HTMLElement);

  hasTitle(donate.instructions.title);
  expect(screen.getByText(IBAN)).toBeTruthy();
  const code = screen.getByText(CODE);
  expect(code.className).toBe("whitespace-nowrap");
  expect(code.parentElement?.textContent).toBe(pledge.transferInstructions.purpose);
  // At 320 px the long first word fits only in the smaller size.
  expect(code.parentElement?.className).toContain("text-[19px] min-[360px]:text-[22px]");
  expect(screen.getByRole("link", { name: donate.instructions.status }).getAttribute("href")).toBe(
    `/pledges/${CODE}?t=test-token`,
  );
});

it.each(["ROUND_SUSPENDED", "SCHOOL_SUSPENDED", "RECIPIENT_NOT_VERIFIED"] as const)(
  "says why there are no instructions: %s",
  async (transferBlock) => {
    await open({ transferInstructions: null, transferBlock });

    hasTitle(text.titles.PENDING);
    expect(screen.getByText(text.blocked[transferBlock])).toBeTruthy();
    // Neither the day nor the code: nothing may ask for the transfer above a Note that forbids it.
    expect(steps()[1]).toBe(text.steps.transfer);
    expect(instructionsButton()).toBeNull();
    // Whoever has paid before has nothing to do: the school can still confirm it.
    expect(screen.getByText(text.alreadyTransferred)).toBeTruthy();
  },
);

it("shows a pledge of a cancelled round as stopped, and what to do after a transfer", async () => {
  await open({ transferInstructions: null, transferBlock: "ROUND_CANCELLED" });

  hasTitle(text.titles.ROUND_CANCELLED);
  expect(steps()).toEqual([
    `${text.steps.created}20 იანვარი, 2027`,
    text.steps.stopped + text.steps.cancelledText,
  ]);
  expect(screen.getByText(text.alreadyTransferred)).toBeTruthy();
  expect(screen.getByRole("link", { name: text.openRound })).toBeTruthy();
  expect(instructionsButton()).toBeNull();
});

// Goes away together with the schema in `load-pledge.ts`.
it("understands the previous API, which sends no reason", async () => {
  await open({ transferBlock: undefined });
  expect(instructionsButton()).toBeTruthy();
  cleanup();

  await open({ transferBlock: undefined, transferInstructions: null });
  expect(screen.getByText(text.blocked.RECIPIENT_NOT_VERIFIED)).toBeTruthy();
  cleanup();

  await open({ status: "EXPIRED", transferBlock: undefined, transferInstructions: null });
  hasTitle(text.titles.EXPIRED);
  expect(screen.queryByText(text.blocked.RECIPIENT_NOT_VERIFIED)).toBeNull();
});

it("shows a pledge as expired from the day after the last one", async () => {
  await open({
    transferInstructions: null,
    transferBlock: "DEADLINE_PASSED",
    round: { ...pledge.round, fundraisingEndsAt: "2027-01-20" },
  });

  hasTitle(text.titles.EXPIRED);
  expect(steps()[1]).toContain("ბოლო დღე იყო 20 იანვარი, 2027");
  expect(screen.getByText(text.transferredInTime)).toBeTruthy();
  expect(screen.queryByText(text.alreadyTransferred)).toBeNull();
  expect(instructionsButton()).toBeNull();
});

it("writes the year of the deadline first, inside the sentence", async () => {
  vi.setSystemTime(new Date("2026-12-31T08:00:00.000Z"));
  await open();

  expect(steps()[1]).toContain("2027 წლის 3 თებერვლამდე, დანიშნულებაში კოდით");
});

it.each([
  ["CONFIRMED", 4, text.notReceipt],
  ["EXPIRED", 2, text.transferredInTime],
  ["CANCELLED", 2, text.steps.cancelledText],
] as const)("explains a pledge that is %s", async (status, stepCount, explanation) => {
  await open({ status, transferInstructions: null });

  hasTitle(text.titles[status]);
  expect(steps()).toHaveLength(stepCount);
  expect(screen.getByText(explanation)).toBeTruthy();
  expect(instructionsButton()).toBeNull();
  for (const reason of Object.values(text.blocked)) {
    expect(screen.queryByText(reason)).toBeNull();
  }
  expect(screen.getByRole("link", { name: text.openRound })).toBeTruthy();
});

it("shows what the school received and when, not what was promised", async () => {
  await open({
    status: "CONFIRMED",
    transferInstructions: null,
    confirmation: { receivedTetri: "4550", bankDate: "2027-01-21" },
  });

  expect(steps().slice(1, 3)).toEqual([
    `${text.steps.received}ბანკის თარიღი: 21 იანვარი, 2027`,
    `${text.steps.confirmed}მიღებულია 45,50\u00a0₾. თანხა უკვე ჩანს საჯარო ჯამში.`,
  ]);
  const amounts = screen.getAllByText("45,50 ₾");
  expect(amounts.map(({ className }) => className)).toEqual(["tabular-nums", "tabular-nums"]);
  expect(screen.queryByText("50,00 ₾")).toBeNull();
});

it("is not found with a wrong token or an unknown code", async () => {
  answer({ code: "PLEDGE_NOT_FOUND" }, 404);
  await expect(pageOf()).rejects.toMatchObject(NOT_FOUND);
});

it("does not ask the API without a token or with something that is not a code", async () => {
  answer(pledge);

  await expect(
    PledgePage({ params: Promise.resolve({ code: CODE }), searchParams: Promise.resolve({}) }),
  ).rejects.toMatchObject(NOT_FOUND);
  await expect(pageOf(CODE, ["a", "b"])).rejects.toMatchObject(NOT_FOUND);
  await expect(pageOf("../me")).rejects.toMatchObject(NOT_FOUND);

  expect(requested).toEqual([]);
});

it("fails without the token in the error when the API does not answer properly", async () => {
  answer({}, 500);
  const error: unknown = await pageOf().catch((reason: unknown) => reason);
  expect(String(error)).toContain("500");
  expect(String(error)).not.toContain("test-token");
});

it("stays out of search engines and does not pass its address on", async () => {
  expect(await generateMetadata()).toEqual({
    title: text.title,
    robots: { index: false },
    referrer: "no-referrer",
  });
});
