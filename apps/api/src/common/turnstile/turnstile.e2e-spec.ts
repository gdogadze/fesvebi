import { Controller, Module, Post } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";
import { Public } from "../decorators/public.decorator";
import { RequireTurnstile } from "../decorators/require-turnstile.decorator";

const PATH = "/api/v1/probe";

@Public()
@Controller("probe")
class ProbeController {
  @Post()
  @RequireTurnstile()
  create() {
    return { created: true };
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe("@RequireTurnstile", () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp({}, [ProbeModule]);
  });

  afterAll(() => test.app.close());

  const refusal = {
    type: "about:blank",
    title: "Forbidden",
    status: 403,
    code: "TURNSTILE_FAILED",
  };

  it("refuses a request without a token", async () => {
    await request(test.app.getHttpServer()).post(PATH).expect(403, refusal);
  });

  it("refuses a request with an invalid token", async () => {
    await request(test.app.getHttpServer())
      .post(PATH)
      .set("X-Turnstile-Token", "invalid")
      .expect(403, refusal);
  });

  it("accepts a request with a valid token", async () => {
    await request(test.app.getHttpServer())
      .post(PATH)
      .set("X-Turnstile-Token", FakeTurnstileService.VALID_TOKEN)
      .expect(201, { created: true });
  });

  it("documents the header in the API contract", async () => {
    const response = await request(test.app.getHttpServer()).get("/api/v1/openapi.json");
    const { paths } = response.body as { paths: Record<string, { post: unknown }> };

    expect(paths[PATH]?.post).toMatchObject({
      parameters: [{ name: "X-Turnstile-Token", in: "header", required: true }],
    });
  });
});
