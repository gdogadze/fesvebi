// @vitest-environment jsdom
// The File of jsdom cannot be sent with the fetch of Node.js.
import { File } from "node:buffer";
import type { SchoolProfileDtoOutput } from "@fesvebi/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import messages from "../../../../messages/ka.json";
import { SchoolProfilePanel } from "@/features/school/components/school-profile-panel";

const { schoolProfile: text, errors, fileUpload, panel } = messages;
const API = `${location.origin}/api/v1`;
const UPLOAD_URL = "https://storage.example/incoming/logo";
const FILE_ID = "3f0e8a52-7c1b-4d6e-9a2f-5b8c7d6e4f10";
const NEW_LOGO_URL = "https://storage.example/public/new-logo";
const LOGO = new File(["logo"], "logo.png", { type: "image/png" });

const PROFILE: SchoolProfileDtoOutput = {
  name: "სატესტო სკოლა",
  slug: "satesto-skola",
  address: "სატესტო ქუჩა 1",
  description: null,
  logoUrl: "https://storage.example/public/old-logo",
  status: "ACTIVE",
};

/** The profile that the API has, and the bodies of the changes it received. */
let stored: SchoolProfileDtoOutput;
let changes: Record<string, unknown>[];

const refuse = (status: number, code: string) =>
  http.patch(`${API}/school`, () => HttpResponse.json({ code }, { status }));

const server = setupServer(
  http.get(`${API}/school`, () => HttpResponse.json(stored)),
  http.patch(`${API}/school`, async ({ request }) => {
    const { logoFileId, ...texts } = (await request.json()) as Record<string, unknown>;
    changes.push({ ...texts, ...(logoFileId !== undefined && { logoFileId }) });
    stored = { ...stored, ...texts, ...(logoFileId !== undefined && { logoUrl: NEW_LOGO_URL }) };
    return HttpResponse.json(stored);
  }),
  http.post(`${API}/files/presign`, async ({ request }) => {
    expect(await request.json()).toMatchObject({ purpose: "SCHOOL_LOGO", mimeType: LOGO.type });
    return HttpResponse.json({ id: FILE_ID, uploadUrl: UPLOAD_URL, uploadToken: "upload-token" });
  }),
  http.put(UPLOAD_URL, () => new HttpResponse()),
  http.post(`${API}/files/${FILE_ID}/complete`, () =>
    HttpResponse.json({ id: FILE_ID, publicUrl: NEW_LOGO_URL }),
  ),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  stored = PROFILE;
  changes = [];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      <QueryClientProvider client={client}>
        <SchoolProfilePanel />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

async function renderForm() {
  renderPanel();
  await screen.findByLabelText(text.slug);
}

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const logo = () => screen.getByRole("img", { name: text.logoAlt }).getAttribute("src");
const logoButton = () => screen.getByRole("button", { name: new RegExp(`^${text.logoFile}`) });
const save = () => fireEvent.click(screen.getByRole("button", { name: text.save }));

async function uploadLogo() {
  const input = document.querySelector("input[type=file]") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [LOGO] } });
  await screen.findByText(fileUpload.uploaded.replace("{name}", LOGO.name));
}

function descriptionOf(element: HTMLElement): string {
  const ids = element.getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent).join("");
}

describe("SchoolProfilePanel", () => {
  it("shows the profile and says that old links keep working", async () => {
    renderPanel();
    expect(screen.getByRole("status").textContent).toBe(text.loading);

    await screen.findByLabelText(text.slug);

    expect(field(text.slug).value).toBe(PROFILE.slug);
    expect(field(text.address).value).toBe(PROFILE.address);
    expect(field(text.description).value).toBe("");
    expect(logo()).toBe(PROFILE.logoUrl);
    expect(descriptionOf(field(text.slug))).toBe(text.slugHint);
  });

  it("saves the texts, an emptied one as null, and keeps the logo", async () => {
    await renderForm();
    type(text.slug, "new-address");
    type(text.address, "  ");
    type(text.description, " ერთი\nორი ");

    save();

    const note = await screen.findByText(text.saved);
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(changes).toEqual([{ slug: "new-address", address: null, description: "ერთი\nორი" }]);
    expect(field(text.description).value).toBe("ერთი\nორი");
    type(text.address, "სატესტო ქუჩა 2");
    await waitFor(() => expect(screen.queryByText(text.saved)).toBeNull());
  });

  it("sends only what was changed, so that newer values of other fields stay", async () => {
    await renderForm();
    stored = { ...stored, description: "სხვა ადმინისტრატორის ტექსტი" };
    type(text.address, "სატესტო ქუჩა 2");

    save();

    await screen.findByText(text.saved);
    expect(changes).toEqual([{ address: "სატესტო ქუჩა 2" }]);
    expect(field(text.description).value).toBe("სხვა ადმინისტრატორის ტექსტი");
  });

  it("does not say that it is saved beside a logo that was refused", async () => {
    await renderForm();
    type(text.address, "სატესტო ქუჩა 2");
    save();
    await screen.findByText(text.saved);
    server.use(
      http.post(`${API}/files/presign`, () =>
        HttpResponse.json({ code: "FILE_TOO_LARGE" }, { status: 422 }),
      ),
    );

    const input = document.querySelector("input[type=file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [LOGO] } });

    await screen.findByText(errors.FILE_TOO_LARGE);
    expect(screen.queryByText(text.saved)).toBeNull();
  });

  it("previews an uploaded logo and saves it once", async () => {
    await renderForm();

    await uploadLogo();
    expect(logo()).toBe(NEW_LOGO_URL);
    expect(changes).toEqual([]);
    save();
    await screen.findByText(text.saved);

    expect(logo()).toBe(NEW_LOGO_URL);
    expect(logoButton().textContent).toBe(fileUpload.choose);
    save();
    await waitFor(() => expect(changes).toHaveLength(2));
    expect(changes.map(({ logoFileId }) => logoFileId)).toEqual([FILE_ID, undefined]);
  });

  it.each([
    ["Not A Slug", text.slugInvalid],
    ["ab", text.slugInvalid],
    // The name of a page of the web app.
    ["apply", errors.SCHOOL_SLUG_TAKEN],
  ])("refuses the address %j without sending it", async (slug, message) => {
    await renderForm();
    type(text.slug, slug);

    save();

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(field(text.slug).getAttribute("aria-invalid")).toBe("true");
    expect(descriptionOf(field(text.slug))).toBe(message);
    expect(document.activeElement).toBe(field(text.slug));
    expect(changes).toEqual([]);
  });

  it("points to the address when another school has it", async () => {
    server.use(refuse(409, "SCHOOL_SLUG_TAKEN"));
    await renderForm();
    type(text.slug, "taken-address");

    save();

    await screen.findByText(errors.SCHOOL_SLUG_TAKEN);
    expect(descriptionOf(field(text.slug))).toBe(errors.SCHOOL_SLUG_TAKEN);
    expect(field(text.slug).value).toBe("taken-address");
    await waitFor(() => expect(document.activeElement).toBe(field(text.slug)));
  });

  it("goes back to the old logo when the API cannot use the new one", async () => {
    server.use(refuse(422, "SCHOOL_LOGO_UNUSABLE"));
    await renderForm();
    await uploadLogo();

    save();

    await screen.findByText(errors.SCHOOL_LOGO_UNUSABLE);
    expect(descriptionOf(logoButton())).toBe(errors.SCHOOL_LOGO_UNUSABLE + text.logoHint);
    expect(logo()).toBe(PROFILE.logoUrl);
  });

  it.each([
    ["a missing right", 403, "FORBIDDEN", errors.FORBIDDEN],
    ["an unknown error", 500, "INTERNAL_SERVER_ERROR", text.failed],
  ])("keeps the form after %s", async (_name, status, code, message) => {
    server.use(refuse(status, code));
    await renderForm();
    type(text.address, "სატესტო ქუჩა 2");

    save();

    const note = await screen.findByText(message);
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(field(text.address).value).toBe("სატესტო ქუჩა 2");
  });

  it("offers to load the profile again", async () => {
    server.use(http.get(`${API}/school`, () => HttpResponse.json({}, { status: 500 })));
    renderPanel();
    const retry = await screen.findByRole("button", { name: panel.retry });
    expect(screen.getByText(text.loadFailed)).toBeTruthy();
    server.resetHandlers();

    fireEvent.click(retry);

    expect(await screen.findByLabelText(text.slug)).toBeTruthy();
  });
});
