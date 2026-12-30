// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, MouseEvent, ReactElement } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/ka.json";
import HomePage, { generateMetadata } from "./page";
import SchoolsPage from "./schools/page";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: (namespace?: "schools" | "home") =>
      Promise.resolve(createTranslator({ locale: "ka", messages, namespace })),
  };
});

// Without a running app the real one leaves every click to the browser.
vi.mock("next/link", () => ({
  default: (props: ComponentProps<"a">) => (
    <a {...props} onClick={(event: MouseEvent) => event.preventDefault()} />
  ),
}));

const { schools: text, home, municipality, schoolSuggestion } = messages;
const API = "http://api.example";
const school = (number: number, logoUrl: string | null = null) => ({
  slug: `test-school-${number}`,
  name: `სატესტო სკოლა ${number}`,
  municipality: { nameKa: "სატესტო მუნიციპალიტეტი" },
  logoUrl,
});

let requested: string[];
let page: { items: ReturnType<typeof school>[]; nextCursor: string | null };
const server = setupServer(
  http.get(`${API}/api/v1/municipalities`, () =>
    HttpResponse.json([{ id: "test-1", nameKa: "სატესტო მუნიციპალიტეტი" }]),
  ),
  http.get(`${API}/api/v1/schools`, ({ request }) => {
    requested.push(new URL(request.url).search);
    return HttpResponse.json(page);
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  requested = [];
  page = { items: [], nextCursor: null };
  vi.stubEnv("API_INTERNAL_URL", API);
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.unstubAllEnvs();
});

afterAll(() => server.close());

const withTexts = (element: ReactElement) => (
  <NextIntlClientProvider locale="ka" messages={messages}>
    {element}
  </NextIntlClientProvider>
);
const show = (element: ReactElement) => render(withTexts(element));
const schoolsPage = (searchParams: Record<string, string>) =>
  SchoolsPage({ searchParams: Promise.resolve(searchParams) });
const openSchools = async (searchParams: Record<string, string> = {}) =>
  show(await schoolsPage(searchParams));
const hrefOf = (name: string | RegExp) => screen.getByRole("link", { name }).getAttribute("href");

describe("/schools", () => {
  it("lists the schools with links to their pages", async () => {
    page.items = [school(1, "https://storage.example/logo"), school(2)];

    const { container } = await openSchools();

    const list = screen.getByRole("list", { name: text.found });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(hrefOf(/სატესტო სკოლა 1/)).toBe("/schools/test-school-1");
    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(hrefOf(schoolSuggestion.title)).toBe("/suggest-school");
    expect(screen.queryByRole("link", { name: text.nextPage })).toBeNull();
  });

  it("searches with the address and keeps the search in the form and the next page", async () => {
    page = { items: [school(1)], nextCursor: "next" };

    await openSchools({ q: "სატესტო", municipalityId: "test-1" });

    const search = new URLSearchParams({ q: "სატესტო", municipalityId: "test-1" });
    expect(requested).toEqual([`?${search}`]);
    expect(screen.getByLabelText<HTMLInputElement>(text.name).value).toBe("სატესტო");
    expect(screen.getByLabelText<HTMLSelectElement>(municipality.label).value).toBe("test-1");
    expect(hrefOf(text.nextPage)).toBe(`/schools?${search}&cursor=next`);
  });

  it("empties the form when a link leads back to the whole list", async () => {
    const { rerender } = await openSchools({ q: "სატესტო", municipalityId: "test-1" });

    rerender(withTexts(await schoolsPage({})));

    expect(screen.getByLabelText<HTMLInputElement>(text.name).value).toBe("");
    expect(screen.getByLabelText<HTMLSelectElement>(municipality.label).value).toBe("");
  });

  it("loads the next page in full, so that it is announced", async () => {
    page = { items: [school(1)], nextCursor: "next" };
    await openSchools();
    let isLeftToBrowser: boolean | undefined;
    const onClick = (event: Event) => {
      isLeftToBrowser = !event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener("click", onClick, { once: true });

    fireEvent.click(screen.getByRole("link", { name: text.nextPage }));

    expect(isLeftToBrowser).toBe(true);
  });

  it.each([
    [{ q: "სატესტო", municipalityId: "test-1" }, text.noName],
    [{ q: "", municipalityId: "test-1" }, text.noMunicipality],
    [{}, text.noSchools],
  ])("explains an empty result of %j", async (search, title) => {
    await openSchools(search);

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(title);
    expect(hrefOf(schoolSuggestion.title)).toBe("/suggest-school");
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("/", () => {
  it("shows the first three schools and a link to all of them", async () => {
    page = { items: [school(1), school(2), school(3)], nextCursor: "next" };

    show(await HomePage());

    expect(requested).toEqual(["?limit=3"]);
    expect(screen.getByRole("heading", { name: text.chooseTitle })).toBeTruthy();
    const section = screen.getByRole("region", { name: text.chooseTitle });
    expect(within(section).getAllByRole("listitem")).toHaveLength(3);
    expect(hrefOf(/სატესტო სკოლა 3/)).toBe("/schools/test-school-3");
    expect(hrefOf(text.all)).toBe("/schools");
  });

  it("has no section for schools while there are none", async () => {
    show(await HomePage());

    expect(screen.queryByRole("region", { name: text.chooseTitle })).toBeNull();
    expect(screen.queryByRole("link", { name: text.all })).toBeNull();
  });

  it("explains the path of the money step by step", async () => {
    show(await HomePage());

    const path = screen.getByRole("region", { name: home.howItWorks });
    const { choose, transfer, confirm, report } = home.steps;
    expect(within(path).getByText(home.noCustody)).toBeTruthy();
    expect(
      within(path)
        .getAllByRole("listitem")
        .map((step) => within(step).getByRole("heading", { level: 2 }).textContent),
    ).toEqual([choose.title, transfer.title, confirm.title, report.title]);
  });

  it("leads to the schools and to both forms", async () => {
    show(await HomePage());

    expect(hrefOf(home.chooseSchool)).toBe("/schools");
    expect(hrefOf(schoolSuggestion.title)).toBe("/suggest-school");
    expect(hrefOf(new RegExp(home.apply))).toBe("/schools/apply");
  });

  it("has its own title and description", async () => {
    expect(await generateMetadata()).toEqual({ title: home.title, description: home.intro });
  });

  it("can be built without the API, but a later error keeps the last good page", async () => {
    server.use(http.get(`${API}/api/v1/schools`, () => new HttpResponse(null, { status: 503 })));

    await expect(HomePage()).rejects.toThrow("GET /api/v1/schools failed: 503");

    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    show(await HomePage());
    expect(screen.queryByRole("region", { name: text.chooseTitle })).toBeNull();
  });
});
