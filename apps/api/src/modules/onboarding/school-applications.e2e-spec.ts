import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createFile } from "../../../test/factories/file.factory";
import { createMunicipality } from "../../../test/factories/municipality.factory";
import { createUser } from "../../../test/factories/user.factory";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";

const OPERATORS = ["operator-1@example.com", "operator-2@example.com"];

let test: TestApp;
let municipalityId: string;

beforeAll(async () => {
  test = await createTestApp();
  municipalityId = (await createMunicipality(test.prisma)).id;
  for (const email of OPERATORS) {
    await createUser(test.prisma, { email, platformRole: "OPERATOR" });
  }
  await createUser(test.prisma, { email: "donor@example.com" });
});

beforeEach(async () => {
  await test.prisma.schoolApplication.deleteMany();
  test.mail.sent.length = 0;
});

afterAll(() => test.app.close());

/** A valid application with a letter of its own. */
async function application(changes: object = {}) {
  return {
    schoolName: "სატესტო სკოლა",
    registryCode: "000000000",
    municipalityId,
    contactName: "სატესტო კონტაქტი",
    contactEmail: "contact@example.com",
    contactPhone: "+995 000 00 00 00",
    authorizationLetterFileId: (await createFile(test.prisma)).id,
    ...changes,
  };
}

function submit(body: object, token: string = FakeTurnstileService.VALID_TOKEN) {
  return request(test.app.getHttpServer())
    .post("/api/v1/school-applications")
    .set("X-Turnstile-Token", token)
    .send(body);
}

const stored = () => test.prisma.schoolApplication.findMany();

describe("POST /school-applications", () => {
  it("stores the application of a guest as submitted and repeats no contact details", async () => {
    const body = await application();

    const response = await submit(body).expect(201);

    const [saved, ...others] = await stored();
    expect(others).toEqual([]);
    expect(saved).toMatchObject({
      ...body,
      status: "SUBMITTED",
      reviewedById: null,
      reviewNote: null,
      reviewedAt: null,
      schoolId: null,
    });
    expect(response.body).toEqual({ id: saved?.id, status: "SUBMITTED" });
  });

  it("does not need a phone number", async () => {
    await submit(await application({ contactPhone: undefined })).expect(201);

    expect(await stored()).toMatchObject([{ contactPhone: null }]);
  });

  it("does not let the sender choose the status or the school", async () => {
    await submit(await application({ status: "APPROVED", schoolId: "other" })).expect(201);

    expect(await stored()).toMatchObject([{ status: "SUBMITTED", schoolId: null }]);
  });

  it("sends every operator, and nobody else, an email with only a link to the panel", async () => {
    const body = await application();

    await submit(body).expect(201);

    await vi.waitFor(() => expect(test.mail.sent).toHaveLength(OPERATORS.length));
    expect(test.mail.sent.map(({ to }) => to).sort()).toEqual(OPERATORS);
    for (const message of test.mail.sent) {
      expect(message.html).toContain('href="http://localhost:3000/operator/applications"');
      expect(message.inlineImages.map(({ cid }) => cid)).toEqual(["logo"]);
      const { schoolName, registryCode, contactName, contactEmail, contactPhone } = body;
      const written = [schoolName, registryCode, contactName, contactEmail, contactPhone];
      for (const text of written) expect(message.html).not.toContain(text);
      expect(message.html).not.toContain(body.authorizationLetterFileId);
    }
  });

  it("keeps the application when the emails cannot be sent", async () => {
    const attempts = test.mail.attempts;
    test.mail.failure = new Error("Resend is down");
    try {
      await submit(await application()).expect(201);
      await vi.waitFor(() => expect(test.mail.attempts).toBe(attempts + OPERATORS.length));
    } finally {
      test.mail.failure = undefined;
    }

    expect(await stored()).toHaveLength(1);
  });

  it.each(["", "invalid"])("refuses the Turnstile token %j", async (token) => {
    const response = await submit(await application(), token).expect(403);

    expect(response.body).toMatchObject({ code: "TURNSTILE_FAILED" });
    expect(await stored()).toEqual([]);
  });

  it("names every invalid field", async () => {
    const body = await application({
      schoolName: "",
      registryCode: "12345",
      contactEmail: "not-an-email",
      contactPhone: "none",
      authorizationLetterFileId: "not-an-id",
    });

    const response = await submit(body).expect(400);

    const { code, errors } = response.body as { code: string; errors: { path: string }[] };
    expect(code).toBe("VALIDATION_FAILED");
    expect(errors.map(({ path }) => path)).toEqual([
      "schoolName",
      "registryCode",
      "contactEmail",
      "contactPhone",
      "authorizationLetterFileId",
    ]);
    expect(await stored()).toEqual([]);
  });

  it("refuses an unknown municipality", async () => {
    const response = await submit(await application({ municipalityId: "missing" })).expect(422);

    expect(response.body).toMatchObject({ code: "MUNICIPALITY_NOT_FOUND" });
    expect(await stored()).toEqual([]);
  });

  describe("with a letter that cannot be used", () => {
    const refusal = { status: 422, code: "AUTHORIZATION_LETTER_UNUSABLE" };

    it("refuses a file that does not exist or was not completed", async () => {
      const response = await submit(await application({ authorizationLetterFileId: randomUUID() }));

      expect(response.body).toMatchObject(refusal);
      expect(await stored()).toEqual([]);
    });

    it("refuses a file with another purpose", async () => {
      const { id } = await createFile(test.prisma, "SCHOOL_LOGO");

      const response = await submit(await application({ authorizationLetterFileId: id }));

      expect(response.body).toMatchObject(refusal);
      expect(await stored()).toEqual([]);
    });

    it("refuses the letter of another application and sends no second email", async () => {
      const first = await application();
      await submit(first).expect(201);
      await vi.waitFor(() => expect(test.mail.sent).toHaveLength(OPERATORS.length));

      const response = await submit({ ...first, schoolName: "სხვა სატესტო სკოლა" });

      expect(response.body).toMatchObject(refusal);
      expect(await stored()).toMatchObject([{ schoolName: first.schoolName }]);
      expect(test.mail.sent).toHaveLength(OPERATORS.length);
    });

    it("accepts one of two applications that send the same letter at once", async () => {
      const body = await application();

      const responses = await Promise.all([submit(body), submit(body)]);

      expect(responses.map(({ status }) => status).sort()).toEqual([201, 422]);
      expect(await stored()).toHaveLength(1);
    });
  });
});

it("stores a letter with one application only, also past the service", async () => {
  const data = await application();
  await test.prisma.schoolApplication.create({ data });

  const insertAgain = test.prisma.$executeRaw`
    INSERT INTO "school_application"
      ("id", "schoolName", "registryCode", "municipalityId", "contactName", "contactEmail",
       "authorizationLetterFileId")
    VALUES ('second', 'x', 'x', ${municipalityId}, 'x', 'x', ${data.authorizationLetterFileId})`;

  await expect(insertAgain).rejects.toThrow("school_application_authorizationLetterFileId_key");
});
