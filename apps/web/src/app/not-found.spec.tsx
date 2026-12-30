// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../messages/ka.json";
import PublicLayout from "./(public)/layout";
import PublicNotFound, { generateMetadata as publicMetadata } from "./(public)/not-found";
import NotFound, { generateMetadata as rootMetadata } from "./not-found";

vi.mock("next/navigation", () => ({ usePathname: () => "/missing" }));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: (namespace: "notFound") =>
      Promise.resolve(createTranslator({ locale: "ka", messages, namespace })),
  };
});

afterEach(cleanup);

const { notFound, layout } = messages;
const noLayout = ({ children }: { children: ReactNode }) => children;

describe.each([
  { name: "an unknown address", Layout: noLayout, Page: NotFound, metadata: rootMetadata },
  {
    name: "a missing public page",
    Layout: PublicLayout,
    Page: PublicNotFound,
    metadata: publicMetadata,
  },
])("$name", ({ Layout, Page, metadata }) => {
  it("leads home and has the header and the footer of the site once", () => {
    render(
      <NextIntlClientProvider locale="ka" messages={messages}>
        <Layout>
          <Page />
        </Layout>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(notFound.title);
    expect(screen.getByRole("link", { name: notFound.homeLink }).getAttribute("href")).toBe("/");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getAllByRole("navigation", { name: layout.nav })).toHaveLength(1);
    expect(screen.getAllByRole("navigation", { name: layout.footerNav })).toHaveLength(1);
  });

  it("has its own title", async () => {
    expect(await metadata()).toEqual({ title: notFound.title });
  });
});
