import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "./create-test-app";

describe("application", () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(() => test.app.close());

  it("serves the OpenAPI document", async () => {
    const response = await request(test.app.getHttpServer())
      .get("/api/v1/openapi.json")
      .expect(200);

    expect(response.body).toMatchObject({
      openapi: expect.stringMatching(/^3\./) as string,
      paths: { "/health": {} },
    });
  });

  it("returns the standard error body for an unknown route", async () => {
    await request(test.app.getHttpServer()).get("/api/v1/nope").expect(404, {
      type: "about:blank",
      title: "Not Found",
      status: 404,
      code: "NOT_FOUND",
    });
  });
});
