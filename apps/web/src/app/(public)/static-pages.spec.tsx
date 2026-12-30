// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/ka.json";
import AboutPage, { generateMetadata as aboutMetadata } from "./about/page";
import PrivacyPage, { generateMetadata as privacyMetadata } from "./privacy/page";
import TermsPage, { generateMetadata as termsMetadata } from "./terms/page";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: (namespace?: "about" | "privacy" | "terms") =>
      Promise.resolve(createTranslator({ locale: "ka", messages, namespace })),
  };
});

afterEach(cleanup);

const { about, privacy, terms, legal } = messages;

describe.each([
  { path: "/about", Page: AboutPage, metadata: aboutMetadata, text: about, isTemporary: false },
  {
    path: "/privacy",
    Page: PrivacyPage,
    metadata: privacyMetadata,
    text: privacy,
    isTemporary: true,
  },
  { path: "/terms", Page: TermsPage, metadata: termsMetadata, text: terms, isTemporary: true },
])("$path", ({ Page, metadata, text, isTemporary }) => {
  it("shows every section of its text", async () => {
    render(await Page());

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(text.title);
    const sections = Object.values(text.sections);
    expect(screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent)).toEqual(
      sections.map(({ title }) => title),
    );
    for (const section of sections) expect(screen.getByText(section.text)).toBeTruthy();
  });

  it(isTemporary ? "says that the text is temporary" : "is not marked as temporary", async () => {
    render(await Page());

    expect(screen.queryAllByText(legal.temporary)).toHaveLength(isTemporary ? 1 : 0);
  });

  it("has its own title and description", async () => {
    expect(await metadata()).toEqual({ title: text.title, description: text.description });
  });
});
