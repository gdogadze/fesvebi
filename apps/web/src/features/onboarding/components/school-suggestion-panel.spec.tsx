// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { QueryProvider } from "@/features/auth/components/query-provider";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const { schoolSuggestion: text, errors } = messages;
const API = `${location.origin}/api/v1`;
const SCHOOL = "სატესტო სკოლა";
const label = (message: string) => message.replace(/<\/?optional>/g, "");
const MUNICIPALITY = label(text.municipality);
const MESSAGE = label(text.message);
const EMAIL = label(text.email);

let sent: { token: string | null; body: unknown }[];

const suggest = (respond: () => Response) =>
  http.post(`${API}/school-suggestions`, async ({ request }) => {
    sent.push({
      token: request.headers.get("X-Turnstile-Token"),
      body: await request.json(),
    });
    return respond();
  });

const server = setupServer(
  http.get(`${API}/municipalities`, () =>
    HttpResponse.json([{ id: "test-1", nameKa: "სატესტო მუნიციპალიტეტი" }]),
  ),
  suggest(() => new HttpResponse(null, { status: 204 })),
);

/** Cloudflare's script. It gives a new token on start and after every reset. */
let tokens: number;
let giveToken: () => void;
const turnstileApi = {
  render: (_container: HTMLElement, options: Turnstile.RenderParameters) => {
    giveToken = () => {
      tokens += 1;
      options.callback?.(`token-${tokens}`);
    };
    return "widget";
  },
  reset: () => void setTimeout(() => giveToken()),
  remove: () => {},
};

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  sent = [];
  tokens = 0;
  vi.resetModules();
  vi.stubGlobal("turnstile", turnstileApi);
});

afterEach(() => {
  cleanup();
  document.querySelectorAll("script").forEach((script) => script.remove());
  server.resetHandlers();
  vi.unstubAllGlobals();
});

afterAll(() => server.close());

async function renderPanel({ isBlocked = false } = {}) {
  if (isBlocked) vi.stubGlobal("turnstile", undefined);
  // next/script remembers loaded scripts, so every test gets fresh modules.
  const { SchoolSuggestionPanel } = await import("./school-suggestion-panel");
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <QueryProvider>
        <SchoolSuggestionPanel />
      </QueryProvider>
    </NextIntlClientProvider>,
  );
  await act(async () => {
    document.querySelector('script[src*="cloudflare"]')?.dispatchEvent(new Event("load"));
    await Promise.resolve();
  });
  if (!isBlocked) act(() => giveToken());
  await screen.findByRole("option", { name: "სატესტო მუნიციპალიტეტი" });
}

const type = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: text.submit }));
const sentTitle = () => screen.findByRole("heading", { name: text.sentTitle });
const descriptionOf = (field: HTMLElement) =>
  document.getElementById(field.getAttribute("aria-describedby") ?? "")?.textContent;

describe("SchoolSuggestionPanel", () => {
  it("sends every field and shows that it was sent", async () => {
    await renderPanel();
    expect(screen.getByRole("option", { name: text.chooseMunicipality })).toBeTruthy();
    expect(descriptionOf(screen.getByLabelText(MESSAGE))).toBe(text.messageHint);
    expect(descriptionOf(screen.getByLabelText(EMAIL))).toBe(text.emailHint);
    type(text.schoolName, ` ${SCHOOL} `);
    type(MUNICIPALITY, "test-1");
    type(MESSAGE, "სატესტო მიზეზი");
    type(EMAIL, "guest@example.com");

    send();

    const heading = await sentTitle();
    expect(document.activeElement).toBe(heading);
    expect(screen.queryByRole("button")).toBeNull();
    expect(sent).toEqual([
      {
        token: "token-1",
        body: {
          schoolName: SCHOOL,
          municipalityId: "test-1",
          message: "სატესტო მიზეზი",
          suggesterEmail: "guest@example.com",
        },
      },
    ]);
  });

  it("needs only the name of the school", async () => {
    await renderPanel();
    type(text.schoolName, SCHOOL);
    type(MESSAGE, "  ");

    send();

    await sentTitle();
    expect(sent).toEqual([{ token: "token-1", body: { schoolName: SCHOOL } }]);
  });

  it("says so when Turnstile is blocked, and keeps the form", async () => {
    await renderPanel({ isBlocked: true });
    type(text.schoolName, SCHOOL);

    send();

    expect(await screen.findByText(errors.TURNSTILE_FAILED)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(text.schoolName).value).toBe(SCHOOL);
    const submit = screen.getByRole("button", { name: text.submit });
    expect(submit.getAttribute("aria-disabled")).toBeNull();
    expect(sent).toEqual([]);
  });

  it("ties an error to every invalid field and sends nothing", async () => {
    await renderPanel();
    type(EMAIL, "not-an-email");

    send();

    expect(await screen.findAllByRole("alert")).toHaveLength(2);
    for (const [name, message] of [
      [text.schoolName, text.schoolNameMissing],
      [EMAIL, text.emailInvalid],
    ] as const) {
      const field = screen.getByLabelText(name);
      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(descriptionOf(field)).toBe(message);
    }
    expect(document.activeElement).toBe(screen.getByLabelText(text.schoolName));
    expect(sent).toEqual([]);
  });

  it.each([
    [
      "a known error",
      () => HttpResponse.json({ code: "TURNSTILE_FAILED" }, { status: 403 }),
      errors.TURNSTILE_FAILED,
    ],
    ["an unreachable API", () => HttpResponse.error(), text.failed],
  ])(
    "keeps the form after %s and sends it again with a new token",
    async (_name, respond, message) => {
      server.use(suggest(respond));
      await renderPanel();
      type(text.schoolName, SCHOOL);

      send();

      const note = await screen.findByText(message);
      expect(note.closest("[aria-live=polite]")).toBeTruthy();
      server.resetHandlers();
      send();
      await sentTitle();
      expect(sent.map(({ token }) => token)).toEqual(["token-1", "token-2"]);
    },
  );
});
