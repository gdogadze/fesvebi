import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMunicipality } from "../../../test/factories/municipality.factory";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";

let test: TestApp;
let municipalityId: string;

beforeAll(async () => {
  test = await createTestApp();
  municipalityId = (await createMunicipality(test.prisma)).id;
});

beforeEach(async () => {
  await test.prisma.schoolSuggestion.deleteMany();
});

afterAll(() => test.app.close());

const suggestion = (changes: object = {}) => ({
  schoolName: "სატესტო სკოლა",
  municipalityId,
  message: "სატესტო მიზეზი",
  suggesterEmail: "guest@example.com",
  ...changes,
});

function submit(body: object, token: string = FakeTurnstileService.VALID_TOKEN) {
  return request(test.app.getHttpServer())
    .post("/api/v1/school-suggestions")
    .set("X-Turnstile-Token", token)
    .send(body);
}

const stored = () => test.prisma.schoolSuggestion.findMany();

describe("POST /school-suggestions", () => {
  it("stores the suggestion of a guest and answers with nothing", async () => {
    const response = await submit(suggestion()).expect(204);

    expect(response.text).toBe("");
    const saved = await stored();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject(suggestion());
  });

  it("needs only the name of the school", async () => {
    await submit({ schoolName: " სატესტო სკოლა " }).expect(204);

    expect(await stored()).toMatchObject([
      { schoolName: "სატესტო სკოლა", municipalityId: null, message: null, suggesterEmail: null },
    ]);
  });

  it("has no place for an amount", async () => {
    await submit(suggestion({ amountTetri: "5000" })).expect(204);

    const [saved = {}] = await stored();
    expect(Object.keys(saved).sort()).toEqual(
      [...Object.keys(suggestion()), "id", "createdAt"].sort(),
    );
  });

  it.each(["", "invalid"])("refuses the Turnstile token %j", async (token) => {
    const response = await submit(suggestion(), token).expect(403);

    expect(response.body).toMatchObject({ code: "TURNSTILE_FAILED" });
    expect(await stored()).toEqual([]);
  });

  it("names every invalid field", async () => {
    const response = await submit({
      schoolName: " ",
      municipalityId: "",
      message: "ა".repeat(1001),
      suggesterEmail: "not-an-email",
    }).expect(400);

    const { code, errors } = response.body as { code: string; errors: { path: string }[] };
    expect(code).toBe("VALIDATION_FAILED");
    expect(errors.map(({ path }) => path)).toEqual([
      "schoolName",
      "municipalityId",
      "message",
      "suggesterEmail",
    ]);
    expect(await stored()).toEqual([]);
  });

  it("refuses an unknown municipality", async () => {
    const response = await submit(suggestion({ municipalityId: "missing" })).expect(422);

    expect(response.body).toMatchObject({ code: "MUNICIPALITY_NOT_FOUND" });
    expect(await stored()).toEqual([]);
  });
});
