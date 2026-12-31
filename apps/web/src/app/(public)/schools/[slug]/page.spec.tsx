// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../messages/ka.json";
import SchoolPage, { generateMetadata, generateStaticParams } from "./page";

const API = "http://api.example";
const school = {
  slug: "test-school",
  name: "სატესტო სკოლა",
  municipality: { nameKa: "სატესტო მუნიციპალიტეტი" },
  address: "სატესტო ქუჩა 1",
  description: "სატესტო აღწერა",
  logoUrl: "https://storage.example/logo",
  suspended: false,
  rounds: [] as object[],
};

const server = setupServer();
const answer = (body: object, status = 200) =>
  server.use(http.get(`${API}/api/v1/schools/:slug`, () => HttpResponse.json(body, { status })));

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => vi.stubEnv("API_INTERNAL_URL", API));

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(() => server.close());

const propsOf = (slug: string) => ({ params: Promise.resolve({ slug }) });
const open = async (slug = school.slug) =>
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      {await SchoolPage(propsOf(slug))}
    </NextIntlClientProvider>,
  );

describe("/schools/[slug]", () => {
  it("shows the school", async () => {
    answer(school);

    const { container } = await open();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(school.name);
    for (const text of [school.municipality.nameKa, school.address, school.description]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(container.querySelector("img")?.getAttribute("src")).toBe(school.logoUrl);
    expect(screen.queryByText(messages.schools.suspended)).toBeNull();
    expect(await generateMetadata(propsOf(school.slug))).toEqual({ title: school.name });
  });

  it("is made on the first visit and kept under the tag of its address, for an hour at most", async () => {
    answer(school);
    const request = vi.spyOn(globalThis, "fetch");

    await open();

    expect(generateStaticParams()).toEqual([]);
    expect(request.mock.calls[0]?.[1]).toEqual({
      next: { revalidate: 3600, tags: ["school:test-school"] },
    });
  });

  it("opens for a suspended school, with a note", async () => {
    answer({ ...school, address: null, description: null, logoUrl: null, suspended: true });

    await open();

    expect(screen.getByText(messages.schools.suspended)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(school.name);
  });

  const round = {
    id: "openround",
    number: 2,
    status: "FUNDRAISING",
    goalTetri: "50000",
    confirmedTetri: "25000",
    fundraisingStartsAt: "2099-01-15",
    fundraisingEndsAt: "2099-02-15",
    program: { title: "სატესტო პროგრამა" },
  };
  const closed = { ...round, id: "closedround", number: 1, status: "CLOSED" };

  it("lists the public rounds with links to their pages", async () => {
    answer({ ...school, rounds: [round, closed] });

    await open();

    const list = within(screen.getByRole("region", { name: messages.rounds.title }));
    const [first, second] = list.getAllByRole("listitem");
    expect(first?.textContent).toContain(messages.rounds.statuses.FUNDRAISING);
    expect(first?.textContent).toContain("250,00\u00a0₾ დადასტურებულია 500,00\u00a0₾-დან");
    expect(
      list.getAllByRole("progressbar").map((bar) => bar.getAttribute("aria-valuenow")),
    ).toEqual(["50"]);
    expect(first?.textContent).toContain("შეგროვება სრულდება 2099 წლის 15 თებერვალს");
    expect(second?.textContent).toContain(messages.rounds.statuses.CLOSED);
    expect(second?.textContent).not.toContain("₾");
    expect(
      list.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["რაუნდის ნახვა: სატესტო პროგრამა, რაუნდი 2", "/rounds/openround"],
      ["რაუნდის ნახვა: სატესტო პროგრამა, რაუნდი 1", "/rounds/closedround"],
    ]);
  });

  it("says when a round starts, but not for a suspended school", async () => {
    const starts = "შეგროვება დაიწყება 2099 წლის 15 იანვარს";
    const rounds = [{ ...round, status: "READY" }];

    answer({ ...school, rounds });
    await open();
    expect(screen.getByText(starts)).toBeTruthy();
    cleanup();

    answer({ ...school, rounds, suspended: true });
    await open();
    expect(screen.queryByText(starts)).toBeNull();
    expect(screen.getByRole("link", { name: /რაუნდის ნახვა/ })).toBeTruthy();
  });

  it("has no section for rounds while there are none", async () => {
    answer(school);

    await open();

    expect(screen.queryByRole("heading", { name: messages.rounds.title })).toBeNull();
  });

  it("redirects an old slug for now, also after the school takes it back", async () => {
    const redirectTo = (slug: string) => ({
      digest: expect.stringMatching(
        new RegExp(`^NEXT_REDIRECT;.*;/schools/${slug};307;$`),
      ) as string,
    });

    answer({ ...school, slug: "second-slug" });
    await expect(open("first-slug")).rejects.toMatchObject(redirectTo("second-slug"));

    answer({ ...school, slug: "first-slug" });
    await expect(open("second-slug")).rejects.toMatchObject(redirectTo("first-slug"));
    await open("first-slug");
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };

  it("is not found when no school ever had the slug", async () => {
    answer({ code: "SCHOOL_NOT_FOUND" }, 404);

    await expect(open()).rejects.toMatchObject(NOT_FOUND);
    await expect(generateMetadata(propsOf(school.slug))).rejects.toMatchObject(NOT_FOUND);
  });

  it("is not found without asking the API when the address cannot be a slug", async () => {
    const request = vi.spyOn(globalThis, "fetch");

    await expect(open("..%2Fmunicipalities")).rejects.toMatchObject(NOT_FOUND);

    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    [404, { code: "NOT_FOUND" }],
    [503, {}],
  ])("fails, so that nothing is cached, on another answer: %s %j", async (status, body) => {
    answer(body, status);

    await expect(open()).rejects.toThrow(`GET /api/v1/schools/test-school failed: ${status}`);
  });
});
