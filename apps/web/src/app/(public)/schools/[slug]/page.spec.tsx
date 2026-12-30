// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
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
    <NextIntlClientProvider locale="ka" messages={messages}>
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
