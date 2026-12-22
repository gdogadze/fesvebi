import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";

describe("GET /health", () => {
  let test: TestApp;

  afterEach(() => test.app.close());

  it("succeeds when the database is reachable", async () => {
    test = await createTestApp();

    const response = await request(test.app.getHttpServer())
      .get("/health")
      .expect(200, { status: "ok" });

    expect(response.headers).toMatchObject({
      "x-request-id": expect.any(String) as string,
      "x-content-type-options": "nosniff",
      "strict-transport-security": expect.any(String) as string,
    });
    expect(response.headers).not.toHaveProperty("x-powered-by");
  });

  it("reports failure when the database is unreachable", async () => {
    // Nothing listens on port 1.
    test = await createTestApp({ DATABASE_URL: "postgresql://test:test@127.0.0.1:1/test" });

    await request(test.app.getHttpServer()).get("/health").expect(503, {
      type: "about:blank",
      title: "Service Unavailable",
      status: 503,
      code: "DATABASE_UNAVAILABLE",
    });
  });
});
