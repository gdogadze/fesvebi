// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import messages from "../../messages/ka.json";
import { LoadFailure } from "./load-failure";

const { errors, panel } = messages;
const FALLBACK = "Not loaded";
const retry = vi.fn();

afterEach(() => {
  cleanup();
  retry.mockClear();
});

function renderFailure(status?: number, code?: string) {
  const error = Object.assign(new Error(), { status, info: { code } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <main tabIndex={-1}>
        <LoadFailure error={error} fallback={FALLBACK} retry={retry} />
      </main>
    </NextIntlClientProvider>,
  );
}

it.each([
  ["a refusal", 403, "FORBIDDEN", errors.FORBIDDEN],
  ["something that does not exist", 404, "NOT_FOUND", FALLBACK],
])("does not offer to try again after %s", (_name, status, code, text) => {
  renderFailure(status, code);

  expect(screen.getByRole("alert").textContent).toBe(text);
  expect(screen.queryByRole("button")).toBeNull();
});

it.each([
  ["an unreachable API", undefined],
  ["too many requests", 429],
  ["an error of the API", 500],
])("tries again after %s, and moves the focus to what holds the data", (_name, status) => {
  renderFailure(status);
  const button = screen.getByRole("button", { name: panel.retry });
  button.focus();

  fireEvent.click(button);

  expect(retry).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(screen.getByRole("main"));
});
