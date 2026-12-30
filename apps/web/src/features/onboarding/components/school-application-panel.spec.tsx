// @vitest-environment jsdom
// The File of jsdom cannot be sent with the fetch of Node.js.
import { File } from "node:buffer";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";
import { QueryProvider } from "@/features/auth/components/query-provider";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const { schoolApplication: text, municipality, fileUpload, errors } = messages;
const API = `${location.origin}/api/v1`;
const UPLOAD_URL = "https://storage.example/incoming/letter";
const FILE_ID = "3f0e8a52-7c1b-4d6e-9a2f-5b8c7d6e4f10";
const LETTER = new File(["%PDF-1.7"], "letter.pdf", { type: "application/pdf" });
const PHONE = "ტელეფონი (არასავალდებულო)";

interface Sent {
  step: string;
  token: string | null;
  contentType: string | null;
  body: unknown;
}
let sent: Sent[];

/** Records the request and answers it. */
function answer(step: string, respond: () => Response) {
  return async ({ request }: { request: Request }) => {
    const body = await request.text();
    sent.push({
      step,
      token: request.headers.get("X-Turnstile-Token"),
      contentType: request.headers.get("Content-Type"),
      body: step === "put" ? body : JSON.parse(body),
    });
    return respond();
  };
}
const refuse = (status: number, code: string) => () => HttpResponse.json({ code }, { status });

const presign = (respond: () => Response) =>
  http.post(`${API}/files/presign`, answer("presign", respond));
const put = (respond: () => Response) => http.put(UPLOAD_URL, answer("put", respond));
const apply = (respond: () => Response) =>
  http.post(`${API}/school-applications`, answer("apply", respond));

const server = setupServer(
  http.get(`${API}/municipalities`, () =>
    HttpResponse.json([{ id: "test-1", nameKa: "სატესტო მუნიციპალიტეტი" }]),
  ),
  presign(() =>
    HttpResponse.json({ id: FILE_ID, uploadUrl: UPLOAD_URL, uploadToken: "upload-token" }),
  ),
  put(() => new HttpResponse()),
  http.post(
    `${API}/files/${FILE_ID}/complete`,
    answer("complete", () => HttpResponse.json({ id: FILE_ID, publicUrl: null })),
  ),
  apply(() => HttpResponse.json({ id: "test-application", status: "SUBMITTED" }, { status: 201 })),
);

/** Cloudflare's script. It gives a new token on start and after every reset. */
let tokens: number;
let giveToken: () => void;
let failToken: () => void;
const turnstileApi = {
  render: (_container: HTMLElement, options: Turnstile.RenderParameters) => {
    giveToken = () => {
      tokens += 1;
      options.callback?.(`token-${tokens}`);
    };
    failToken = () => void options["error-callback"]?.("300010");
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

async function renderPanel({ hasToken = true } = {}) {
  // next/script remembers loaded scripts, so every test gets fresh modules.
  const { SchoolApplicationPanel } = await import("./school-application-panel");
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <QueryProvider>
        <SchoolApplicationPanel />
      </QueryProvider>
    </NextIntlClientProvider>,
  );
  await act(async () => {
    document.querySelector('script[src*="cloudflare"]')?.dispatchEvent(new Event("load"));
    await Promise.resolve();
  });
  if (hasToken) act(() => giveToken());
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const letterButton = () => screen.getByRole("button", { name: new RegExp(`^${text.letter}`) });

function chooseLetter(file = LETTER) {
  const input = document.querySelector("input[type=file]") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

async function fillIn() {
  await screen.findByRole("option", { name: "სატესტო მუნიციპალიტეტი" });
  type(text.schoolName, "სატესტო სკოლა");
  type(text.registryCode, "000000000");
  type(municipality.label, "test-1");
  type(text.contactName, "სატესტო კონტაქტი");
  type(text.contactEmail, "contact@example.com");
}

const uploaded = () => screen.findByText(fileUpload.uploaded.replace("{name}", LETTER.name));

function send() {
  fireEvent.click(screen.getByRole("button", { name: text.submit }));
}

const steps = () => sent.map(({ step }) => step);

describe("SchoolApplicationPanel", () => {
  it("uploads the letter, sends the application and shows that it was sent", async () => {
    await renderPanel();
    await fillIn();
    chooseLetter();
    await uploaded();

    send();

    const heading = await screen.findByRole("heading", { name: text.sentTitle });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText(text.sentNote.replace("{email}", "contact@example.com"))).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(sent).toMatchObject([
      {
        step: "presign",
        token: "token-1",
        body: { purpose: "AUTHORIZATION_LETTER", mimeType: LETTER.type, size: LETTER.size },
      },
      { step: "put", token: null, contentType: LETTER.type, body: "%PDF-1.7" },
      { step: "complete", body: { uploadToken: "upload-token" } },
      // A token works only once, so this is the next one.
      { step: "apply", token: "token-2" },
    ]);
    expect(sent.at(-1)?.body).toEqual({
      schoolName: "სატესტო სკოლა",
      registryCode: "000000000",
      municipalityId: "test-1",
      contactName: "სატესტო კონტაქტი",
      contactEmail: "contact@example.com",
      authorizationLetterFileId: FILE_ID,
    });
  });

  it("ties an error to every invalid field and sends nothing", async () => {
    await renderPanel();
    type(text.registryCode, "12345");
    type(PHONE, "123");

    send();

    expect(await screen.findAllByRole("alert")).toHaveLength(7);
    const fields = [
      [text.schoolName, text.invalid.schoolName],
      [text.registryCode, text.invalid.registryCode],
      [municipality.label, text.invalid.municipalityId],
      [text.contactName, text.invalid.contactName],
      [text.contactEmail, text.invalid.contactEmail],
      [PHONE, text.invalid.contactPhone],
    ] as const;
    for (const [label, message] of fields) {
      const field = screen.getByLabelText(label);
      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(descriptionOf(field)).toBe(message);
    }
    expect(descriptionOf(letterButton())).toBe(
      text.invalid.authorizationLetterFileId + text.letterHint,
    );
    expect(document.activeElement).toBe(screen.getByLabelText(text.schoolName));
    expect(sent).toEqual([]);
  });

  it("moves the focus to the letter when only the letter is missing", async () => {
    await renderPanel();
    await fillIn();

    send();

    await screen.findByText(text.invalid.authorizationLetterFileId);
    expect(document.activeElement).toBe(letterButton());
  });

  it("starts the upload when the first token arrives and cannot be sent before it ends", async () => {
    await renderPanel({ hasToken: false });

    chooseLetter();

    await screen.findByText(fileUpload.uploading.replace("{name}", LETTER.name));
    expect(letterButton().getAttribute("aria-disabled")).toBe("true");
    const submit = screen.getByRole("button", { name: text.submit });
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(submit);
    expect(sent).toEqual([]);

    act(() => giveToken());

    await uploaded();
    expect(steps()).toEqual(["presign", "put", "complete"]);
    expect(submit.getAttribute("aria-disabled")).toBeNull();
  });

  it.each([
    ["the API refuses the file", presign(refuse(422, "FILE_TOO_LARGE")), errors.FILE_TOO_LARGE],
    ["the storage refuses the file", put(() => new HttpResponse(null, { status: 403 })), null],
    ["the storage cannot be reached", put(() => HttpResponse.error()), null],
  ])("explains it when %s, and lets the visitor try again", async (_name, handler, message) => {
    server.use(handler);
    await renderPanel();

    chooseLetter();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(message ?? fileUpload.failed);
    expect(descriptionOf(letterButton())).toBe(alert.textContent + text.letterHint);
    server.resetHandlers();
    chooseLetter();
    await uploaded();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("gives the upload back when Turnstile is blocked", async () => {
    vi.stubGlobal("turnstile", undefined);
    await renderPanel({ hasToken: false });
    await fillIn();

    chooseLetter();

    expect((await screen.findByRole("alert")).textContent).toBe(errors.TURNSTILE_FAILED);
    expect(letterButton().getAttribute("aria-disabled")).toBe("false");
    expect(screen.getByLabelText<HTMLInputElement>(text.schoolName).value).toBe("სატესტო სკოლა");
    expect(sent).toEqual([]);
  });

  it("gives the form back when Turnstile fails after the upload", async () => {
    vi.stubGlobal("turnstile", { ...turnstileApi, reset: () => failToken() });
    await renderPanel();
    await fillIn();
    chooseLetter();
    await uploaded();
    const submit = screen.getByRole("button", { name: text.submit });
    submit.focus();

    send();

    const note = await screen.findByText(errors.TURNSTILE_FAILED);
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(submit.getAttribute("aria-disabled")).toBeNull();
    expect(document.activeElement).toBe(submit);
    expect(screen.getByLabelText<HTMLInputElement>(text.schoolName).value).toBe("სატესტო სკოლა");
    expect(steps()).toEqual(["presign", "put", "complete"]);
  });

  it("asks for the letter again when the API cannot use it", async () => {
    server.use(apply(refuse(422, "AUTHORIZATION_LETTER_UNUSABLE")));
    await renderPanel();
    await fillIn();
    chooseLetter();
    await uploaded();

    send();

    await screen.findByText(errors.AUTHORIZATION_LETTER_UNUSABLE);
    expect(letterButton().textContent).toBe(fileUpload.choose);
    expect(document.activeElement).toBe(letterButton());
  });

  it.each([
    ["a known error", refuse(403, "TURNSTILE_FAILED"), errors.TURNSTILE_FAILED],
    ["an unknown error", refuse(500, "INTERNAL_SERVER_ERROR"), text.failed],
    ["an unreachable API", () => HttpResponse.error(), text.failed],
  ])(
    "keeps the form after %s and sends it again with a new token",
    async (_name, respond, message) => {
      server.use(apply(respond));
      await renderPanel();
      await fillIn();
      chooseLetter();
      await uploaded();

      send();

      const note = await screen.findByText(message);
      expect(note.closest("[aria-live=polite]")).toBeTruthy();
      server.resetHandlers();
      send();
      await screen.findByRole("heading", { name: text.sentTitle });
      expect(sent.filter(({ step }) => step === "apply").map(({ token }) => token)).toEqual([
        "token-2",
        "token-3",
      ]);
    },
  );
});

function descriptionOf(element: HTMLElement): string {
  const ids = element.getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent).join("");
}
