// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";

const { panel } = messages;
const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  vi.resetModules();
  router.replace.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function signOutWith(respond: () => Promise<Response>) {
  const requested: string[] = [];
  vi.stubGlobal("fetch", (input: string | URL | Request) => {
    requested.push(input instanceof Request ? input.url : String(input));
    return respond();
  });
  // The auth client takes `fetch` when it is created, so every test gets a new one.
  const { PanelSignOut } = await import("./panel-sign-out");
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <PanelSignOut />
    </NextIntlClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: panel.signOut }));
  return requested;
}

it("ends the session and goes to the login page", async () => {
  const requested = await signOutWith(() => Promise.resolve(Response.json({ success: true })));

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  expect(requested[0]).toContain("/api/auth/sign-out");
});

it("stays when the session could not be ended", async () => {
  await signOutWith(() => Promise.reject(new Error("offline")));

  expect(await screen.findByText(panel.signOutFailed)).toBeTruthy();
  expect(router.replace).not.toHaveBeenCalled();
});
