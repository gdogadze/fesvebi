// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import messages from "../../messages/ka.json";
import NotFound from "./not-found";

vi.mock("next/navigation", () => ({ usePathname: () => "/missing" }));

it("leads home and keeps the header and the footer of the site", () => {
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <NotFound />
    </NextIntlClientProvider>,
  );

  const { notFound, layout } = messages;
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(notFound.title);
  expect(screen.getByRole("link", { name: notFound.homeLink }).getAttribute("href")).toBe("/");
  expect(screen.getByRole("navigation", { name: layout.nav })).toBeTruthy();
  expect(screen.getByRole("navigation", { name: layout.footerNav })).toBeTruthy();
});
