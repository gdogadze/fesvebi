import request from "supertest";
import { afterEach, beforeEach, describe, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMunicipality } from "../../../test/factories/municipality.factory";

describe("GET /api/v1/municipalities", () => {
  let test: TestApp;

  beforeEach(async () => {
    test = await createTestApp();
  });

  afterEach(() => test.app.close());

  it("lists all municipalities in Georgian alphabetical order without a session", async () => {
    const last = await createMunicipality(test.prisma, { id: "test-a", nameKa: "ჰ სატესტო" });
    const first = await createMunicipality(test.prisma, { id: "test-c", nameKa: "ა სატესტო" });
    const middle = await createMunicipality(test.prisma, { id: "test-b", nameKa: "ქ სატესტო" });

    await request(test.app.getHttpServer())
      .get("/api/v1/municipalities")
      .expect(200, [first, middle, last]);
  });
});
