import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module";
import { configureApp } from "../../configure-app";

describe("API", () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it("GET /health reports failure when the database is unreachable", async () => {
    await request(app.getHttpServer()).get("/health").expect(503, {
      type: "about:blank",
      title: "Service Unavailable",
      status: 503,
      code: "DATABASE_UNAVAILABLE",
    });
  });

  it("sends security headers and a request ID", async () => {
    const response = await request(app.getHttpServer()).get("/health");

    expect(response.headers).toMatchObject({
      "x-request-id": expect.any(String) as string,
      "x-content-type-options": "nosniff",
      "strict-transport-security": expect.any(String) as string,
    });
    expect(response.headers).not.toHaveProperty("x-powered-by");
  });

  it("GET /api/v1/openapi.json returns the OpenAPI document", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/openapi.json").expect(200);

    expect(response.body).toMatchObject({
      openapi: expect.stringMatching(/^3\./) as string,
      paths: { "/health": {} },
    });
  });

  it("returns the standard error body for an unknown route", async () => {
    await request(app.getHttpServer()).get("/api/v1/nope").expect(404, {
      type: "about:blank",
      title: "Not Found",
      status: 404,
      code: "NOT_FOUND",
    });
  });
});
