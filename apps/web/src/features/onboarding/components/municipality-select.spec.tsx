// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import messages from "../../../../messages/ka.json";
import { MunicipalitySelect } from "./municipality-select";

const { municipality: text } = messages;
const server = setupServer(
  http.get(`${location.origin}/api/v1/municipalities`, () =>
    HttpResponse.json([{ id: "test-1", nameKa: "სატესტო მუნიციპალიტეტი" }]),
  ),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

it("offers to load the list again when it could not be loaded", async () => {
  server.use(
    http.get(`${location.origin}/api/v1/municipalities`, () => HttpResponse.error(), {
      once: true,
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <QueryClientProvider client={client}>
        <MunicipalitySelect id="municipality" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole("option", { name: text.loading })).toBeTruthy();
  expect((await screen.findByRole("alert")).textContent).toBe(text.loadFailed);

  const retry = screen.getByRole("button", { name: text.retry });
  retry.focus();
  fireEvent.click(retry);

  expect(document.activeElement).toBe(screen.getByRole("combobox"));

  expect(await screen.findByRole("option", { name: "სატესტო მუნიციპალიტეტი" })).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});
