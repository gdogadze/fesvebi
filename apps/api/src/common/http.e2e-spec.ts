import {
  Body,
  ConflictException,
  Controller,
  Get,
  type INestApplication,
  Logger,
  Module,
  Post,
} from "@nestjs/common";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { Logger as PinoLogger, LoggerModule } from "nestjs-pino";
import { createZodDto, ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { configureApp } from "../configure-app";
import { AllExceptionsFilter } from "./errors/all-exceptions.filter";
import { loggerOptions } from "./logging/logger-options";

class ProbeDto extends createZodDto(
  z.object({ amount: z.string(), nested: z.object({ n: z.int() }) }),
) {}

@Controller("probe")
class ProbeController {
  private readonly logger = new Logger(ProbeController.name);

  @Post()
  validate(@Body() body: ProbeDto) {
    this.logger.log(
      { email: "donor@example.com", iban: "GE29NB0000000101904917" },
      "saved donor@example.com",
    );
    return body;
  }

  @Get("conflict")
  conflict() {
    throw new ConflictException({ code: "PROBE_CONFLICT", detail: "Already done" });
  }

  @Get("crash")
  crash() {
    throw new Error("could not mail donor@example.com");
  }
}

const lines: string[] = [];

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: [loggerOptions, { write: (line: string) => void lines.push(line) }],
    }),
  ],
  controllers: [ProbeController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
  ],
})
class ProbeModule {}

describe("HTTP conventions", () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [ProbeModule] }).compile();
    app = module.createNestApplication({ bufferLogs: true });
    app.useLogger(app.get(PinoLogger));
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    lines.length = 0;
  });

  afterAll(() => app.close());

  describe("errors", () => {
    it("lists every invalid field", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/probe")
        .send({ nested: { n: "x" } })
        .expect(400);

      expect(response.body).toEqual({
        type: "about:blank",
        title: "Bad Request",
        status: 400,
        code: "VALIDATION_FAILED",
        errors: [
          { path: "amount", code: "invalid_type", message: expect.any(String) as string },
          { path: "nested.n", code: "invalid_type", message: expect.any(String) as string },
        ],
      });
    });

    it("keeps the code and detail of a domain error", async () => {
      await request(app.getHttpServer()).get("/api/v1/probe/conflict").expect(409, {
        type: "about:blank",
        title: "Conflict",
        status: 409,
        code: "PROBE_CONFLICT",
        detail: "Already done",
      });
    });

    it("treats malformed JSON as a client error", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/probe")
        .type("json")
        .send("{")
        .expect(400);

      expect(response.body).toMatchObject({ status: 400, code: "BAD_REQUEST" });
    });

    it("hides the cause of an unexpected error from the client", async () => {
      await request(app.getHttpServer()).get("/api/v1/probe/crash").expect(500, {
        type: "about:blank",
        title: "Internal Server Error",
        status: 500,
        code: "INTERNAL_SERVER_ERROR",
      });
    });
  });

  describe("logs", () => {
    it("carry the request ID on every line and echo it to the caller", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/probe")
        .set("x-request-id", "req-123")
        .send({ amount: "1", nested: { n: 1 } })
        .expect(201);

      expect(response.headers["x-request-id"]).toBe("req-123");
      expect(lines.length).toBeGreaterThanOrEqual(2);
      for (const line of lines) expect(JSON.parse(line)).toMatchObject({ requestId: "req-123" });
    });

    it("replace an unsafe request ID", async () => {
      const response = await request(app.getHttpServer())
        .get("/api/v1/probe/conflict")
        .set("x-request-id", "donor@example.com");

      expect(response.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    });

    it("contain no personal data, credentials or query strings", async () => {
      const server = app.getHttpServer();
      const headers = { authorization: "Bearer s3cret", cookie: "session=s3cret" };
      await request(server)
        .post("/api/v1/probe?token=s3cret")
        .set(headers)
        .send({ amount: "1", nested: { n: 1 } });
      await request(server).get("/api/v1/probe/crash").set(headers);

      const output = lines.join("");
      expect(output).toContain("email:");
      expect(output).toContain("could not mail");
      expect(output).not.toMatch(/donor@example\.com|GE29NB|s3cret/);
    });
  });
});
