// @vitest-environment jsdom
import type {
  ProgramDetailDtoOutput,
  RecipientDetailDtoOutput,
  SchoolRoundDto,
} from "@fesvebi/api-client";
import type { SchoolRole } from "@fesvebi/shared/auth";
import { formatGel } from "@fesvebi/shared/money";
import { roundStatusSchema } from "@fesvebi/shared/rounds/status";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SchoolRoleContext } from "@/features/school/school-role";
import messages from "../../../../messages/ka.json";
import { SchoolRoundsPanel } from "./school-rounds-panel";

const { rounds: text, errors, panel, recipients: recipientsText } = messages;
const { terms, program: programText, transitions, conditions } = text;
const API = `${location.origin}/api/v1/school`;
const PROGRAM = {
  id: "test-program",
  slug: "satesto-programa",
  title: "სატესტო პროგრამა",
  description: "სატესტო აღწერა",
};
const EMPTY: Omit<
  SchoolRoundDto,
  "id" | "number" | "status" | "statusBeforeSuspend" | "statusReason" | "reviewNote"
> = {
  goalTetri: null,
  minScholarshipNetTetri: null,
  selectionCriteria: null,
  eligibleGroup: null,
  allocationRule: null,
  taxNote: null,
  refundPolicy: null,
  feePolicy: null,
  fundraisingStartsAt: null,
  fundraisingEndsAt: null,
  disbursementDeadline: null,
  carryoverDeadline: null,
  recipientId: null,
  disburserId: null,
  previousRoundId: null,
};
/** What a new draft has besides its terms. */
const FRESH = { statusBeforeSuspend: null, statusReason: null, reviewNote: null };
const DRAFT: SchoolRoundDto = {
  ...FRESH,
  ...EMPTY,
  id: "test-draft",
  number: 2,
  status: "DRAFT",
  goalTetri: "100050",
  fundraisingStartsAt: "2027-01-15",
  fundraisingEndsAt: "2027-02-15",
  recipientId: "test-verified",
};
const CLOSED: SchoolRoundDto = {
  ...FRESH,
  ...EMPTY,
  id: "test-closed",
  number: 1,
  status: "CLOSED",
};
const RECIPIENT: RecipientDetailDtoOutput = {
  id: "test-verified",
  type: "SCHOOL",
  legalName: "სატესტო სკოლა",
  identificationCode: "000000000",
  accountHolder: "სატესტო სკოლა",
  // Made up: no bank has the code XX.
  iban: "GE57XX0000000000001234",
  bankName: "სატესტო ბანკი",
  treasuryCode: null,
  paymentPurposeTemplate: "{code}",
  revision: 1,
  verifiedAt: "2027-01-10T10:00:00.000Z",
};
const RECIPIENTS = [
  RECIPIENT,
  { ...RECIPIENT, id: "test-unverified", legalName: "სატესტო პარტნიორი", verifiedAt: null },
];

let programs: ProgramDetailDtoOutput[];
let rounds: SchoolRoundDto[];
/** The bodies of the requests that reached the API. */
let sent: { id?: string; body: object }[];
/** The answer to a round that is sent for review. */
let review: () => Response;

const server = setupServer(
  http.get(`${API}/programs`, () => HttpResponse.json(programs)),
  http.get(`${API}/rounds`, () => HttpResponse.json(rounds)),
  http.get(`${API}/recipients`, () => HttpResponse.json(RECIPIENTS)),
  http.post(`${API}/programs`, async ({ request }) => {
    const body = (await request.json()) as object;
    sent.push({ body });
    return HttpResponse.json({ id: PROGRAM.id, ...body }, { status: 201 });
  }),
  http.patch(`${API}/programs/:id`, async ({ params, request }) => {
    const body = (await request.json()) as object;
    sent.push({ id: String(params.id), body });
    return HttpResponse.json({ ...PROGRAM, ...body });
  }),
  http.post(`${API}/rounds`, async ({ request }) => {
    const body = (await request.json()) as object;
    sent.push({ body });
    return HttpResponse.json(
      { ...FRESH, ...EMPTY, ...body, id: "test-new", number: rounds.length + 1, status: "DRAFT" },
      { status: 201 },
    );
  }),
  http.patch(`${API}/rounds/:id`, async ({ params, request }) => {
    const body = (await request.json()) as object;
    sent.push({ id: String(params.id), body });
    return HttpResponse.json({ ...DRAFT, ...body });
  }),
  http.post(`${API}/rounds/:id/transitions`, async ({ params, request }) => {
    sent.push({ id: String(params.id), body: (await request.json()) as object });
    return review();
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  programs = [PROGRAM];
  rounds = [];
  sent = [];
  review = () => HttpResponse.json({ ...DRAFT, status: "IN_REVIEW" });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderPanel(role: SchoolRole = "SCHOOL_ADMIN") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ka" messages={messages} timeZone="Asia/Tbilisi">
      <QueryClientProvider client={client}>
        <SchoolRoleContext value={role}>
          <SchoolRoundsPanel />
        </SchoolRoleContext>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const nameOf = (number: number) => text.name.replace("{number}", String(number));
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const findButton = (name: string) => screen.findByRole<HTMLButtonElement>("button", { name });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const editDraft = text.editOf.replace("{name}", nameOf(DRAFT.number));

/** Testing Library turns the non-breaking spaces of the page into ordinary ones. */
const shown = (tetri: bigint) => formatGel(tetri).replaceAll("\u00a0", " ");

function descriptionOf(element: HTMLElement): string {
  const ids = element.getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent).join("");
}

async function openNew() {
  renderPanel();
  fireEvent.click(await findButton(text.add));
  await findButton(terms.save);
}

async function openDraft() {
  rounds = [DRAFT, CLOSED];
  renderPanel();
  fireEvent.click(await findButton(editDraft));
  await findButton(terms.save);
}

describe("the list", () => {
  it("shows every round with its status, goal and days", async () => {
    rounds = [DRAFT, CLOSED];
    renderPanel();

    const draft = (await screen.findByRole("rowheader", { name: nameOf(2) })).closest("tr");
    const closed = screen.getByRole("rowheader", { name: nameOf(1) }).closest("tr");

    expect(draft?.textContent).toContain(text.statuses.DRAFT);
    expect(draft?.textContent).toContain(formatGel(100050n));
    expect(draft?.textContent).toContain("15\u00a0იანვარი");
    expect(draft?.textContent).toContain("15\u00a0თებერვალი");
    expect(closed?.textContent).toContain(text.statuses.CLOSED);
    expect(closed?.textContent).toContain(text.notSet);
    expect(screen.getByRole("heading", { name: PROGRAM.title })).toBeTruthy();
    expect(screen.getByRole("link", { name: nameOf(2) }).getAttribute("href")).toBe(
      `/school/rounds/${DRAFT.id}`,
    );
  });

  it("offers to change only a draft, and only to the admin", async () => {
    rounds = roundStatusSchema.options.map((status, index) => ({
      ...CLOSED,
      id: `test-${status}`,
      number: index + 1,
      status,
    }));
    renderPanel();
    await findButton(text.add);
    const isEdit = (name: string) => name.startsWith(text.edit);
    expect(screen.getAllByRole("button", { name: isEdit })).toHaveLength(1);
    cleanup();

    renderPanel("SCHOOL_ACCOUNTANT");

    await screen.findByRole("rowheader", { name: nameOf(1) });
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("offers to load again", async () => {
    server.use(http.get(`${API}/rounds`, () => HttpResponse.json({}, { status: 500 })));
    renderPanel();
    const retry = await findButton(panel.retry);
    expect(screen.getByText(text.loadFailed)).toBeTruthy();
    server.resetHandlers();

    fireEvent.click(retry);

    expect(await screen.findByText(text.empty)).toBeTruthy();
  });
});

describe("the program", () => {
  it("is created before the first round, with a slug from its title", async () => {
    programs = [];
    renderPanel();
    await findButton(programText.create);
    expect(screen.queryByRole("button", { name: text.add })).toBeNull();
    expect(screen.getByText(programText.public)).toBeTruthy();
    fireEvent.click(button(programText.create));
    await screen.findByText(programText.titleInvalid);
    expect(descriptionOf(field(programText.description))).toBe(programText.descriptionInvalid);
    type(programText.title, " სატესტო პროგრამა ");
    type(programText.description, PROGRAM.description);

    fireEvent.click(button(programText.create));

    const note = await screen.findByText(programText.saved);
    expect(document.activeElement?.contains(note)).toBe(true);
    const { slug, title, description } = PROGRAM;
    expect(sent).toEqual([{ body: { slug, title, description } }]);
    expect(button(text.add)).toBeTruthy();
  });

  it("is only awaited by the accountant", async () => {
    programs = [];
    renderPanel("SCHOOL_ACCOUNTANT");

    expect(await screen.findByText(programText.none)).toBeTruthy();
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("changes without its slug", async () => {
    renderPanel();
    fireEvent.click(await findButton(programText.edit));
    type(programText.title, "სხვა სახელი");

    fireEvent.click(button(programText.save));

    expect(await screen.findByRole("heading", { name: "სხვა სახელი" })).toBeTruthy();
    expect(sent).toEqual([
      { id: PROGRAM.id, body: { title: "სხვა სახელი", description: PROGRAM.description } },
    ]);
  });

  it("explains that another admin has already created one", async () => {
    programs = [];
    const code = "PROGRAM_ALREADY_EXISTS";
    server.use(http.post(`${API}/programs`, () => HttpResponse.json({ code }, { status: 409 })));
    renderPanel();
    await findButton(programText.create);
    type(programText.title, PROGRAM.title);
    type(programText.description, PROGRAM.description);

    fireEvent.click(button(programText.create));

    expect(await screen.findByText(errors[code])).toBeTruthy();
  });
});

describe("a new round", () => {
  it("is saved half-filled, with the amounts in tetri", async () => {
    await openNew();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: text.add }));
    expect(screen.getByText(terms.public)).toBeTruthy();
    expect(screen.getByText(text.next.title)).toBeTruthy();
    type(terms.goalTetri, "1 000,50");
    type(terms.minScholarshipNetTetri, "500");
    type(terms.selectionCriteria, " სატესტო კრიტერიუმი ");
    type(terms.fundraisingStartsAt, "2027-01-15");
    type(terms.recipientId, "test-verified");

    fireEvent.click(button(terms.save));

    const note = await screen.findByText(text.saved);
    expect(document.activeElement?.contains(note)).toBe(true);
    expect(sent).toEqual([
      {
        body: {
          ...EMPTY,
          goalTetri: "100050",
          minScholarshipNetTetri: "50000",
          selectionCriteria: "სატესტო კრიტერიუმი",
          fundraisingStartsAt: "2027-01-15",
          recipientId: "test-verified",
        },
      },
    ]);
    expect(screen.getByRole("rowheader", { name: nameOf(1) })).toBeTruthy();
  });

  it("has a label on every field", async () => {
    rounds = [CLOSED];
    await openNew();

    const fields = document.querySelectorAll<HTMLInputElement>("input, select, textarea");

    expect(fields).toHaveLength(Object.keys(EMPTY).length);
    for (const { labels } of fields) expect(labels?.[0]?.textContent).toBeTruthy();
  });

  it("tells whether the chosen bank details are verified", async () => {
    await openNew();
    const recipient = field(terms.recipientId);
    expect(descriptionOf(recipient)).toBe("");

    type(terms.recipientId, "test-verified");
    expect(descriptionOf(recipient)).toBe(terms.verified);
    type(terms.recipientId, "test-unverified");
    expect(descriptionOf(recipient)).toBe(terms.unverified);
    expect(descriptionOf(field(terms.disburserId))).toBe("");
  });

  it("explains every wrong field in Georgian and is not sent", async () => {
    await openNew();
    type(terms.goalTetri, "1,000");
    type(terms.minScholarshipNetTetri, "0");
    fireEvent.click(button(terms.save));

    await waitFor(() => expect(descriptionOf(field(terms.goalTetri))).toBe(terms.invalid.amount));
    expect(field(terms.goalTetri).getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(field(terms.goalTetri));
    expect(descriptionOf(field(terms.minScholarshipNetTetri))).toBe(terms.invalid.amount);
    expect(sent).toEqual([]);
  });

  it("explains the rules between the terms, until the other term is corrected", async () => {
    await openNew();
    type(terms.goalTetri, "100");
    type(terms.minScholarshipNetTetri, "500");
    type(terms.fundraisingStartsAt, "2027-02-15");
    type(terms.fundraisingEndsAt, "2027-01-15");
    type(terms.disbursementDeadline, "2027-01-15");
    type(terms.carryoverDeadline, "2027-01-01");

    fireEvent.click(button(terms.save));

    await screen.findByText(terms.invalid.carryoverDeadline);
    for (const name of [
      "minScholarshipNetTetri",
      "fundraisingEndsAt",
      "disbursementDeadline",
      "carryoverDeadline",
    ] as const) {
      expect(descriptionOf(field(terms[name]))).toBe(terms.invalid[name]);
    }
    expect(sent).toEqual([]);
    type(terms.goalTetri, "500");
    type(terms.fundraisingStartsAt, "2027-01-01");
    await waitFor(() => {
      expect(screen.queryByText(terms.invalid.minScholarshipNetTetri)).toBeNull();
      expect(screen.queryByText(terms.invalid.fundraisingEndsAt)).toBeNull();
    });
  });

  it.each([
    ["a suspended school", 403, "SCHOOL_SUSPENDED", errors.SCHOOL_SUSPENDED],
    ["an unknown error", 500, "INTERNAL_SERVER_ERROR", terms.saveFailed],
  ])("stays in the form after %s", async (_name, status, code, message) => {
    server.use(http.post(`${API}/rounds`, () => HttpResponse.json({ code }, { status })));
    await openNew();
    type(terms.goalTetri, "500,00");

    fireEvent.click(button(terms.save));

    const note = await screen.findByText(message);
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect(field(terms.goalTetri).value).toBe("500,00");
  });

  it("offers to load the bank details again", async () => {
    server.use(http.get(`${API}/recipients`, () => HttpResponse.json({}, { status: 500 })));
    renderPanel();
    fireEvent.click(await findButton(text.add));
    const retry = await findButton(panel.retry);
    expect(screen.getByText(recipientsText.loadFailed)).toBeTruthy();
    server.resetHandlers();

    fireEvent.click(retry);

    expect(await findButton(terms.save)).toBeTruthy();
  });
});

describe("a draft", () => {
  it("opens with its terms and sends only what was changed", async () => {
    await openDraft();
    expect(screen.getByRole("heading", { level: 1, name: nameOf(2) })).toBeTruthy();
    expect(field(terms.goalTetri).value).toBe("1000,50");
    expect(field(terms.fundraisingEndsAt).value).toBe("2027-02-15");
    expect(field(terms.recipientId).value).toBe("test-verified");
    type(terms.goalTetri, "2000");
    type(terms.fundraisingEndsAt, "");

    fireEvent.click(button(terms.save));

    await screen.findByText(text.saved);
    expect(sent).toEqual([
      { id: DRAFT.id, body: { goalTetri: "200000", fundraisingEndsAt: null } },
    ]);
    expect(await screen.findByText(shown(200000n))).toBeTruthy();
  });

  it("can follow only an earlier round without a next one", async () => {
    rounds = [
      { ...DRAFT, id: "test-4", number: 4 },
      { ...DRAFT, id: "test-3", number: 3 },
      { ...DRAFT, id: "test-2", number: 2, previousRoundId: CLOSED.id },
      CLOSED,
    ];
    renderPanel();
    fireEvent.click(await findButton(text.editOf.replace("{name}", nameOf(3))));
    await findButton(terms.save);

    const options = [...field(terms.previousRoundId).querySelectorAll("option")];

    expect(options.map(({ textContent }) => textContent)).toEqual([
      terms.noPreviousRound,
      nameOf(2),
    ]);
  });

  it("can be left, and the focus returns to its button", async () => {
    await openDraft();
    type(terms.goalTetri, "2000");

    fireEvent.click(button(text.title));

    await waitFor(() => expect(document.activeElement).toBe(button(editDraft)));
    expect(screen.getByText(shown(100050n))).toBeTruthy();
    expect(sent).toEqual([]);
  });
});

describe("sending for review", () => {
  const FULL: SchoolRoundDto = {
    ...DRAFT,
    minScholarshipNetTetri: "50000",
    selectionCriteria: "სატესტო",
    eligibleGroup: "სატესტო",
    allocationRule: "სატესტო",
    taxNote: "სატესტო",
    refundPolicy: "სატესტო",
    feePolicy: "სატესტო",
    disbursementDeadline: "2027-03-15",
    carryoverDeadline: "2027-04-15",
    disburserId: "test-verified",
  };
  const send = () => fireEvent.click(button(transitions.IN_REVIEW.action));

  it("marks every empty term and sends nothing", async () => {
    await openNew();

    send();

    await screen.findAllByText(terms.invalid.text);
    expect(document.activeElement).toBe(field(terms.goalTetri));
    for (const [name, message] of [
      ["goalTetri", terms.invalid.amount],
      ["taxNote", terms.invalid.text],
      ["eligibleGroup", terms.invalid.text],
      ["carryoverDeadline", terms.invalid.date],
      ["disburserId", terms.invalid.recipient],
    ] as const) {
      expect(descriptionOf(field(terms[name]))).toBe(message);
    }
    expect(sent).toEqual([]);
    type(terms.taxNote, "სატესტო");
    await waitFor(() => expect(descriptionOf(field(terms.taxNote))).toBe(""));
  });

  it("keeps the marks of the terms that are still empty", async () => {
    await openNew();
    send();
    await screen.findAllByText(terms.invalid.text);

    type(terms.goalTetri, "1000");
    type(terms.fundraisingStartsAt, "2027-01-15");
    await waitFor(() => {
      expect(descriptionOf(field(terms.goalTetri))).toBe("");
      expect(descriptionOf(field(terms.fundraisingStartsAt))).toBe("");
    });

    expect(descriptionOf(field(terms.minScholarshipNetTetri))).toContain(terms.invalid.amount);
    for (const name of [
      "fundraisingEndsAt",
      "disbursementDeadline",
      "carryoverDeadline",
    ] as const) {
      expect(descriptionOf(field(terms[name]))).toBe(terms.invalid.date);
    }
    // A filled term is still checked against the others.
    type(terms.fundraisingEndsAt, "2027-02-15");
    await waitFor(() => expect(descriptionOf(field(terms.fundraisingEndsAt))).toBe(""));
    type(terms.fundraisingStartsAt, "2027-03-15");
    await waitFor(() =>
      expect(descriptionOf(field(terms.fundraisingEndsAt))).toBe(terms.invalid.fundraisingEndsAt),
    );
  });

  it("saves the changes first and then closes the form", async () => {
    rounds = [FULL];
    renderPanel();
    fireEvent.click(await findButton(editDraft));
    await findButton(terms.save);
    type(terms.goalTetri, "2000");

    send();

    const note = await screen.findByText(transitions.IN_REVIEW.done);
    expect(document.activeElement?.contains(note)).toBe(true);
    expect(sent).toEqual([
      { id: DRAFT.id, body: { goalTetri: "200000" } },
      { id: DRAFT.id, body: { to: "IN_REVIEW" } },
    ]);
    expect(screen.getByText(text.statuses.IN_REVIEW)).toBeTruthy();
  });

  it("keeps the saved draft open when it is refused, and does not create it twice", async () => {
    server.use(
      http.post(`${API}/rounds`, () => {
        sent.push({ body: {} });
        return HttpResponse.json({ ...FULL, id: "test-new" }, { status: 201 });
      }),
    );
    review = () =>
      HttpResponse.json(
        {
          code: "ROUND_TRANSITION_CONDITION_NOT_MET",
          errors: [
            { path: "recipientId", code: "RECIPIENT_NOT_VERIFIED" },
            { path: "disburserId", code: "RECIPIENT_NOT_VERIFIED" },
          ],
        },
        { status: 409 },
      );
    await openNew();
    type(terms.goalTetri, "1000,50");
    type(terms.minScholarshipNetTetri, "500");
    for (const name of [
      "selectionCriteria",
      "eligibleGroup",
      "allocationRule",
      "taxNote",
      "refundPolicy",
      "feePolicy",
      "fundraisingStartsAt",
      "fundraisingEndsAt",
      "disbursementDeadline",
      "carryoverDeadline",
      "recipientId",
      "disburserId",
    ] as const) {
      type(terms[name], FULL[name] ?? "");
    }

    send();
    expect(await screen.findByText(conditions.RECIPIENT_NOT_VERIFIED)).toBeTruthy();
    expect(sent.map(({ id }) => id)).toEqual([undefined, "test-new"]);
    fireEvent.click(button(terms.save));

    await screen.findByText(text.saved);
    expect(sent.at(-1)).toEqual({ id: "test-new", body: {} });
  });
});
