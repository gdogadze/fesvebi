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
  {
    path: "/about",
    Page: AboutPage,
    metadata: aboutMetadata,
    text: about,
    heading: about.title,
    isTemporary: false,
    isAboutRounds: true,
  },
  {
    path: "/privacy",
    Page: PrivacyPage,
    metadata: privacyMetadata,
    text: privacy,
    heading: privacy.heading,
    isTemporary: true,
    isAboutRounds: false,
  },
  {
    path: "/terms",
    Page: TermsPage,
    metadata: termsMetadata,
    text: terms,
    heading: terms.title,
    isTemporary: true,
    isAboutRounds: true,
  },
])("$path", ({ Page, metadata, text, heading, isTemporary, isAboutRounds }) => {
  it("shows every section of its text", async () => {
    render(await Page());

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(heading);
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

  it(isAboutRounds ? "says that no round is open yet" : "says nothing of rounds", async () => {
    render(await Page());

    expect(screen.queryAllByText(legal.noRound)).toHaveLength(isAboutRounds ? 1 : 0);
  });

  it("has its own title and description", async () => {
    expect(await metadata()).toEqual({ title: text.title, description: text.description });
  });
});

it("lets only the heading of /privacy break, not the footer and the browser title", () => {
  expect(privacy.heading).toContain("\u00ad");
  expect(privacy.heading.replaceAll("\u00ad", "")).toBe(privacy.title);
});
