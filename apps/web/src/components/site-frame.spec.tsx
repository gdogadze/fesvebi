// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../messages/ka.json";
import { SiteFrame } from "./site-frame";

let pathname: string;
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

beforeEach(() => {
  pathname = "/";
});
afterEach(cleanup);

const { layout, schools, schoolSuggestion, about, login, privacy, terms } = messages;
const show = (element: ReactElement) =>
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      {element}
    </NextIntlClientProvider>,
  );
const linksOf = (navigation: string) =>
  within(screen.getByRole("navigation", { name: navigation }))
    .getAllByRole("link")
    .map((link) => [link.textContent, link.getAttribute("href")]);

it("links to the pages of the site from the header and the footer", () => {
  show(<SiteFrame>{null}</SiteFrame>);

  expect(linksOf(layout.nav)).toEqual([
    [schools.title, "/schools"],
    [schoolSuggestion.title, "/suggest-school"],
    [about.title, "/about"],
    [login.title, "/login"],
  ]);
  expect(linksOf(layout.footerNav)).toEqual([
    [about.title, "/about"],
    [privacy.title, "/privacy"],
    [terms.title, "/terms"],
  ]);
});

it.each([
  ["/schools", [[schools.title, "page"]]],
  ["/schools/test-school", [[schools.title, "true"]]],
  ["/rounds/testround", [[schools.title, "true"]]],
  ["/schools/apply", []],
  ["/about", [[about.title, "page"]]],
])("marks the current page in the header at %s", (path, expected) => {
  pathname = path;
  show(<SiteFrame>{null}</SiteFrame>);

  const links = within(screen.getByRole("navigation", { name: layout.nav })).getAllByRole("link");
  const marked = links.filter((link) => link.hasAttribute("aria-current"));
  expect(marked.map((link) => [link.textContent, link.getAttribute("aria-current")])).toEqual(
    expected,
  );
});

it("closes the menu with Escape and gives the focus back to its button", () => {
  show(<SiteFrame>{null}</SiteFrame>);
  const button = screen.getByRole("button", { name: layout.menu });
  fireEvent.click(button);
  const link = screen.getByRole("link", { name: schools.title });
  link.focus();

  fireEvent.keyDown(link, { key: "Escape" });

  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(button);
});

it("opens the menu with the button and closes it when a page is chosen", () => {
  show(<SiteFrame>{null}</SiteFrame>);
  const button = screen.getByRole("button", { name: layout.menu });
  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(document.getElementById(button.getAttribute("aria-controls") ?? "")).toBeTruthy();

  fireEvent.click(button);
  expect(button.getAttribute("aria-expanded")).toBe("true");

  const link = screen.getByRole("link", { name: schools.title });
  link.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(link);
  expect(button.getAttribute("aria-expanded")).toBe("false");
});
