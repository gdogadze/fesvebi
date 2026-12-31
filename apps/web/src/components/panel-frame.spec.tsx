// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import messages from "../../messages/ka.json";
import { PanelFrame } from "./panel-frame";

let pathname: string;
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

afterEach(cleanup);

const onAction = vi.fn();

function renderFrame() {
  const items = [
    { href: "/operator/first", label: "First" },
    { href: "/operator/second", label: "Second" },
    { href: "/operator/first/1/below", label: "Below" },
  ];
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <PanelFrame
        title="Title"
        subtitle="Subtitle"
        action={{ label: "Change", onClick: onAction }}
        items={items}
        signOut={null}
      >
        {null}
      </PanelFrame>
    </NextIntlClientProvider>,
  );
}

it.each(["/operator/second", "/operator/second/1"])("marks the current page at %s", (path) => {
  pathname = path;
  renderFrame();

  expect(screen.getByRole("link", { name: "Second" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("link", { name: "First" }).getAttribute("aria-current")).toBeNull();
});

it("opens the menu with the button and closes it when a page is chosen", () => {
  pathname = "/operator/first";
  renderFrame();
  const button = screen.getByRole("button", { name: messages.layout.menu });
  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(document.getElementById(button.getAttribute("aria-controls") ?? "")).toBeTruthy();

  fireEvent.click(button);
  expect(button.getAttribute("aria-expanded")).toBe("true");

  const link = screen.getByRole("link", { name: "Second" });
  link.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(link);
  expect(button.getAttribute("aria-expanded")).toBe("false");
});

it("closes the menu when its action takes over the page", () => {
  pathname = "/operator/first";
  renderFrame();
  const button = screen.getByRole("button", { name: messages.layout.menu });
  fireEvent.click(button);

  fireEvent.click(screen.getByRole("button", { name: "Change" }));

  expect(onAction).toHaveBeenCalledTimes(1);
  expect(button.getAttribute("aria-expanded")).toBe("false");
});

it.each([
  ["/operator/first/1/below", "Below"],
  ["/operator/first/2/below", "First"],
])("marks only the closest item at %s", (path, name) => {
  pathname = path;
  renderFrame();

  const active = screen.getAllByRole("link").filter((link) => link.ariaCurrent === "page");
  expect(active.map(({ textContent }) => textContent)).toEqual([name]);
});
