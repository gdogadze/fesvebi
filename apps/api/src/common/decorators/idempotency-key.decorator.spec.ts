import { Controller, type INestApplication, Post } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, expect, it } from "vitest";
import { AllExceptionsFilter } from "../errors/all-exceptions.filter";
import { IdempotencyKey } from "./idempotency-key.decorator";

const KEY = "7b0f6a52-3c1e-4d8f-9a27-5e6d4c3b2a10";

@Controller("probe")
class ProbeController {
  @Post()
  create(@IdempotencyKey() key: string) {
    return { key };
  }
}

let app: INestApplication<App>;

beforeAll(async () => {
  const module = await Test.createTestingModule({
    controllers: [ProbeController],
    providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
  }).compile();
  app = module.createNestApplication();
  await app.init();
});

afterAll(() => app.close());

const post = (headers: Record<string, string>) =>
  request(app.getHttpServer()).post("/probe").set(headers);

it("gives the method the key of the request", async () => {
  await post({ "Idempotency-Key": KEY }).expect(201, { key: KEY });
});

it.each([
  ["is missing", {}],
  ["is empty", { "Idempotency-Key": "" }],
])("refuses a request whose key %s", async (_name, headers) => {
  const response = await post(headers).expect(400);

  expect(response.body).toMatchObject({ status: 400, code: "IDEMPOTENCY_KEY_REQUIRED" });
});

it.each(["1", `${KEY}:2`, `${KEY}, ${KEY}`])("refuses %s, which is not a UUID", async (key) => {
  const response = await post({ "Idempotency-Key": key }).expect(400);

  expect(response.body).toMatchObject({
    code: "VALIDATION_FAILED",
    errors: [{ path: "Idempotency-Key" }],
  });
});

it("is a required header in the OpenAPI document", () => {
  const { paths } = SwaggerModule.createDocument(app, new DocumentBuilder().build());

  expect(paths["/probe"]?.post?.parameters).toEqual([
    {
      name: "Idempotency-Key",
      in: "header",
      required: true,
      schema: { type: "string", format: "uuid" },
    },
  ]);
});
