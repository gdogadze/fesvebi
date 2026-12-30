// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { createRef, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../messages/ka.json";
import type { TurnstileHandle } from "./turnstile-widget";

const SITE_KEY = "test-site-key";
const WIDGET_ID = "widget-1";

const api = {
  render:
    vi.fn<(container: HTMLElement, options: Turnstile.RenderParameters) => string | undefined>(),
  reset: vi.fn<(widgetId: string) => void>(),
  remove: vi.fn<(widgetId: string) => void>(),
};
const onTokenChange = vi.fn<(token: string | null) => void>();
const onFailure = vi.fn<() => void>();

async function renderWidget() {
  // next/script remembers loaded scripts, so every test gets fresh modules.
  const { TurnstileWidget } = await import("./turnstile-widget");
  const ref = createRef<TurnstileHandle>();
  const view = render(
    <StrictMode>
      <NextIntlClientProvider locale="ka" messages={messages}>
        <TurnstileWidget ref={ref} onTokenChange={onTokenChange} onFailure={onFailure} />
      </NextIntlClientProvider>
    </StrictMode>,
  );
  return { ...view, ref };
}

function finishScript(event: "load" | "error") {
  const script = document.querySelector('script[src*="challenges.cloudflare.com"]');
  return act(async () => {
    script?.dispatchEvent(new Event(event));
    await Promise.resolve();
  });
}

/** What Cloudflare's script would call on the widget that is on the page. */
function widgetOptions(): Turnstile.RenderParameters {
  const options = api.render.mock.lastCall?.[1];
  if (!options) throw new Error("The widget was not rendered");
  return options;
}

const alertText = () => document.querySelector("[aria-live=polite]")?.textContent;

describe("TurnstileWidget", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", SITE_KEY);
    vi.stubGlobal("turnstile", api);
    api.render.mockReturnValue(WIDGET_ID);
  });

  afterEach(() => {
    cleanup();
    document.querySelectorAll("script").forEach((script) => script.remove());
    vi.resetAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("holds the place of the widget until the script has loaded", async () => {
    await renderWidget();

    expect(screen.getByText(messages.turnstile.label)).toBeTruthy();
    expect(api.render).not.toHaveBeenCalled();

    await finishScript("load");

    expect(screen.queryByText(messages.turnstile.label)).toBeNull();
    expect(widgetOptions().sitekey).toBe(SITE_KEY);
  });

  it("gives the token to the form and takes it back when it expires", async () => {
    await renderWidget();
    await finishScript("load");

    act(() => widgetOptions().callback?.("token-1"));
    expect(onTokenChange).toHaveBeenLastCalledWith("token-1");

    act(() => widgetOptions()["expired-callback"]?.("token-1"));
    expect(onTokenChange).toHaveBeenLastCalledWith(null);

    act(() => widgetOptions().callback?.("token-2"));
    expect(onTokenChange).toHaveBeenLastCalledWith("token-2");
  });

  it("gets a new token when the form resets it, because a token works only once", async () => {
    const { ref } = await renderWidget();
    await finishScript("load");
    act(() => widgetOptions().callback?.("token-1"));

    act(() => ref.current?.reset());

    expect(onTokenChange).toHaveBeenLastCalledWith(null);
    expect(api.reset).toHaveBeenCalledExactlyOnceWith(WIDGET_ID);
  });

  it.each(["error-callback", "unsupported-callback"] as const)(
    "announces a failure from %s and clears it after a later success",
    async (callback) => {
      await renderWidget();
      await finishScript("load");
      expect(alertText()).toBe("");
      expect(onFailure).not.toHaveBeenCalled();

      act(() => widgetOptions()[callback]?.("300010"));

      expect(onFailure).toHaveBeenCalledTimes(1);

      expect(alertText()).toBe(messages.turnstile.error);
      expect(onTokenChange).toHaveBeenLastCalledWith(null);

      act(() => widgetOptions().callback?.("token-1"));
      expect(alertText()).toBe("");
    },
  );

  it("announces that the script could not be loaded", async () => {
    vi.stubGlobal("turnstile", undefined);
    await renderWidget();

    await finishScript("error");

    expect(alertText()).toBe(messages.turnstile.error);
    expect(onFailure).toHaveBeenCalled();
  });

  it.each([
    ["gives no widget", () => api.render.mockReturnValue(undefined)],
    ["was replaced by a blocker", () => vi.stubGlobal("turnstile", undefined)],
  ])("reports a loaded script that %s", async (_name, block) => {
    block();
    await renderWidget();

    await finishScript("load");

    expect(alertText()).toBe(messages.turnstile.error);
    expect(onFailure).toHaveBeenCalled();
  });

  it("removes every widget it rendered", async () => {
    const { unmount } = await renderWidget();
    await finishScript("load");

    unmount();

    expect(api.remove).toHaveBeenCalledTimes(api.render.mock.calls.length);
  });
});
