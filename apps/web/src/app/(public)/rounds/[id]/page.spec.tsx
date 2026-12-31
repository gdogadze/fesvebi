// @vitest-environment jsdom
import { formatGel } from "@fesvebi/shared/money";
import { cleanup, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../messages/ka.json";
import RoundPage, { generateMetadata, generateStaticParams } from "./page";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: (namespace: "rounds") =>
      Promise.resolve(createTranslator({ locale: "ka", messages, namespace })),
  };
});

const { publicRound: text, rounds, schools } = messages;
const API = "http://api.example";
const TITLE = "სატესტო პროგრამა, რაუნდი 2";
const round = {
  id: "testround",
  number: 2,
  status: "FUNDRAISING",
  statusReason: null,
  goalTetri: "1234500",
  confirmedTetri: "250000",
  minScholarshipNetTetri: "50000",
  selectionCriteria: "TEST-CRITERIA",
  eligibleGroup: "TEST-GROUP",
  allocationRule: "TEST-ALLOCATION",
  taxNote: "TEST-TAX",
  refundPolicy: "TEST-REFUND",
  feePolicy: "TEST-FEE",
  fundraisingStartsAt: "2027-01-15",
  fundraisingEndsAt: "2027-02-15",
  disbursementDeadline: "2027-03-15",
  carryoverDeadline: "2027-09-01",
  program: { title: "სატესტო პროგრამა", description: "სატესტო აღწერა" },
  school: { name: "სატესტო სკოლა", slug: "test-school", suspended: false },
  recipient: { legalName: "სატესტო მიმღები", type: "SCHOOL" },
  disburser: { legalName: "სატესტო გამცემი", type: "PARTNER" },
  recipientVerified: true,
  pledgeAllowed: true,
  termsLocked: false,
};

const server = setupServer();
const answer = (body: object, status = 200) =>
  server.use(http.get(`${API}/api/v1/rounds/:id`, () => HttpResponse.json(body, { status })));

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => vi.stubEnv("API_INTERNAL_URL", API));

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(() => server.close());

const propsOf = (id: string) => ({ params: Promise.resolve({ id }) });
const open = async (id = round.id) =>
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      {await RoundPage(propsOf(id))}
    </NextIntlClientProvider>,
  );
const section = (name: string) => within(screen.getByRole("region", { name }));
const rowsOf = (name: string) =>
  section(name)
    .getAllByRole("term")
    .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
const donateLink = () => screen.queryByRole("link", { name: text.donate });

describe("/rounds/[id]", () => {
  it("shows the progress, the terms, and who receives and pays out the money", async () => {
    answer(round);

    await open();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(TITLE);
    expect(screen.getByText(round.program.description)).toBeTruthy();
    expect(screen.getByRole("link", { name: round.school.name }).getAttribute("href")).toBe(
      "/schools/test-school",
    );
    expect(screen.getByText(rounds.statuses.FUNDRAISING)).toBeTruthy();
    const amount = screen.getByText("2500,00 ₾");
    expect(amount.parentElement?.textContent).toBe(
      "2500,00\u00a0₾დადასტურებულია 12\u00a0345,00\u00a0₾-დან",
    );
    expect(rowsOf(text.terms)).toEqual([
      [rounds.terms.recipientId, "სატესტო მიმღები, სკოლა"],
      [rounds.terms.disburserId, "სატესტო გამცემი, პარტნიორი ორგანიზაცია"],
      [rounds.terms.minScholarshipNetTetri, "500,00\u00a0₾ ხელზე მისაღები"],
      [rounds.terms.selectionCriteria, "TEST-CRITERIA"],
      [rounds.terms.eligibleGroup, "TEST-GROUP"],
      [rounds.terms.allocationRule, "TEST-ALLOCATION"],
      [rounds.terms.taxNote, "TEST-TAX"],
      [rounds.terms.feePolicy, "TEST-FEE"],
      [text.remainder, "TEST-REFUND"],
    ]);
    expect(await generateMetadata(propsOf(round.id))).toEqual({ title: TITLE });
  });

  it.each([
    ["0", 0],
    // Something is confirmed, so the line has begun.
    ["1", 1],
    ["250000", 20],
    ["1234499", 99],
    ["1234500", 100],
    // More than the goal: the line is full, and the text has the whole amount.
    ["2469000", 100],
  ])("draws %s confirmed tetri as %d percent of the goal", async (confirmedTetri, percent) => {
    answer({ ...round, confirmedTetri });

    await open();

    const progress = screen.getByRole("progressbar", { name: text.progress });
    expect(progress.getAttribute("aria-valuenow")).toBe(String(percent));
    expect(progress.getAttribute("aria-valuemin")).toBe("0");
    expect(progress.getAttribute("aria-valuemax")).toBe("100");
    const amount = formatGel(BigInt(confirmedTetri)).replaceAll("\u00a0", " ");
    expect(screen.getByText(amount)).toBeTruthy();
  });

  it("shows the goal instead of the progress before the start", async () => {
    answer({ ...round, status: "READY", confirmedTetri: "0" });

    await open();

    expect(screen.getByText("12 345,00 ₾").parentElement?.textContent).toContain(
      rounds.terms.goalTetri,
    );
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("is made on the first visit and kept under the tag of the round, for an hour at most", async () => {
    answer(round);
    const request = vi.spyOn(globalThis, "fetch");

    await open();

    expect(generateStaticParams()).toEqual([]);
    expect(request.mock.calls[0]?.[1]).toEqual({
      next: { revalidate: 3600, tags: ["round:testround"] },
    });
  });

  it("leads to the donation only when the API allows it", async () => {
    answer(round);
    await open();
    expect(donateLink()?.getAttribute("href")).toBe("/donate/testround");
    cleanup();

    answer({ ...round, pledgeAllowed: false });
    await open();
    expect(donateLink()).toBeNull();
  });

  it("says when an approved round starts, always with the year", async () => {
    const year = new Date().getFullYear();
    answer({
      ...round,
      status: "READY",
      pledgeAllowed: false,
      fundraisingStartsAt: `${year}-01-15`,
    });

    await open();

    expect(screen.getByText(`შეგროვება დაიწყება ${year} წლის 15 იანვარს`)).toBeTruthy();
    expect(donateLink()).toBeNull();
  });

  it("tells that the first donation has locked the terms", async () => {
    answer(round);
    await open();
    expect(screen.queryByText(text.locked)).toBeNull();
    cleanup();

    answer({ ...round, termsLocked: true });
    await open();
    expect(screen.getByText(text.locked)).toBeTruthy();
  });

  const { steps } = text;
  it.each([
    [
      "READY",
      [rounds.terms.fundraisingStartsAt, rounds.terms.fundraisingEndsAt],
      [steps.disbursement, steps.carryover],
      0,
    ],
    [
      "FUNDRAISING",
      [steps.started, rounds.terms.fundraisingEndsAt],
      [steps.disbursement, steps.carryover],
      1,
    ],
    ["DISBURSING", [steps.started, steps.ended], [steps.disbursement, steps.carryover], 2],
    ["CLOSED", [steps.started, steps.ended], [steps.disbursed, steps.carriedOver], -1],
  ])("draws how far a round in %s has come", async (status, collecting, after, current) => {
    answer({ ...round, status, pledgeAllowed: false });

    await open();

    const items = section(rounds.terms.sections.dates).getAllByRole("listitem");
    expect(items.map((item) => within(item).getByRole("heading").textContent)).toEqual([
      ...collecting,
      ...after,
    ]);
    expect(items[0]?.textContent).toContain("15 იანვარი, 2027");
    expect(items[2]?.textContent).toContain("15 მარტამდე, 2027");
    expect(items[3]?.textContent).toContain("1 სექტემბრამდე, 2027");
    expect(items.findIndex((item) => item.hasAttribute("aria-current"))).toBe(current);
  });

  it.each(["SUSPENDED", "CANCELLED"] as const)(
    "shows a round in %s with the reason, without a line of steps",
    async (status) => {
      answer({ ...round, status, statusReason: "TEST-REASON", pledgeAllowed: false });

      await open();

      expect(screen.getByText(rounds.stopped[status])).toBeTruthy();
      expect(screen.getByText("მიზეზი: TEST-REASON")).toBeTruthy();
      expect(screen.queryByRole("list")).toBeNull();
      expect(rowsOf(rounds.terms.sections.dates)[1]).toEqual([
        rounds.terms.fundraisingEndsAt,
        "15 თებერვალი, 2027",
      ]);
      expect(donateLink()).toBeNull();
    },
  );

  it("leaves out what a cancelled round never had", async () => {
    const empty = Object.fromEntries(
      Object.entries(round).map(([name, value]) => [
        name,
        typeof value === "string" ? null : value,
      ]),
    );
    const { id, program, school } = round;
    answer({
      ...empty,
      ...{ id, program, school },
      status: "CANCELLED",
      statusReason: "TEST-REASON",
      confirmedTetri: "0",
      recipient: null,
      disburser: null,
      pledgeAllowed: false,
    });

    await open();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(TITLE);
    expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
    expect(screen.queryByText(rounds.terms.goalTetri)).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("opens for a suspended school with a note, and promises no start", async () => {
    const school = { ...round.school, suspended: true };
    answer({ ...round, status: "READY", school, pledgeAllowed: false });

    await open();

    expect(screen.getByText(schools.suspended)).toBeTruthy();
    expect(screen.queryByText(/შეგროვება დაიწყება/)).toBeNull();
    expect(donateLink()).toBeNull();
  });

  const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };

  it("is not found when the round does not exist or is not public", async () => {
    answer({ code: "ROUND_NOT_FOUND" }, 404);

    await expect(open()).rejects.toMatchObject(NOT_FOUND);
    await expect(generateMetadata(propsOf(round.id))).rejects.toMatchObject(NOT_FOUND);
  });

  it("is not found without asking the API when the address cannot be an ID", async () => {
    const request = vi.spyOn(globalThis, "fetch");

    await expect(open("..%2Fschools")).rejects.toMatchObject(NOT_FOUND);

    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    [404, { code: "NOT_FOUND" }],
    [503, {}],
  ])("fails, so that nothing is cached, on another answer: %s %j", async (status, body) => {
    answer(body, status);

    await expect(open()).rejects.toThrow(`GET /api/v1/rounds/testround failed: ${status}`);
  });
});
