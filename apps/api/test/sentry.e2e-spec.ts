import {
  Controller,
  Get,
  type INestApplication,
  Module,
  ServiceUnavailableException,
} from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { sentryPrivacyOptions } from "@fesvebi/shared/sentry";
import * as Sentry from "@sentry/nestjs";
import { LoggerModule } from "nestjs-pino";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AllExceptionsFilter } from "../src/common/errors/all-exceptions.filter";
import { loggerOptions } from "../src/common/logging/logger-options";

@Controller("probe")
class ProbeController {
  @Get("crash")
  crash() {
    Sentry.logger.info("log line for donor@example.com");
    Sentry.addBreadcrumb({ message: "breadcrumb", data: { publicName: "s3cret" } });
    throw new Error("could not mail donor@example.com at https://x.ge/pledges/A?t=s3cret");
  }

  @Get("unavailable")
  unavailable() {
    throw new ServiceUnavailableException();
  }
}

@Module({
  imports: [LoggerModule.forRoot({ pinoHttp: { ...loggerOptions, enabled: false } })],
  controllers: [ProbeController],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
class ProbeModule {}

describe("Sentry reporting", () => {
  /** What the SDK would send over the network. */
  const sent: string[] = [];
  let app: INestApplication<App>;

  beforeAll(async () => {
    Sentry.init({
      ...sentryPrivacyOptions,
      dsn: "https://key@sentry.invalid/1",
      transport: () => ({
        send: (envelope) => {
          sent.push(JSON.stringify(envelope));
          return Promise.resolve({ statusCode: 200 });
        },
        flush: () => Promise.resolve(true),
      }),
    });
    const module = await Test.createTestingModule({ imports: [ProbeModule] }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });

  beforeEach(() => {
    sent.length = 0;
  });

  afterAll(async () => {
    await app.close();
    await Sentry.close();
  });

  it("reports an unhandled error with its request ID and without personal data", async () => {
    await request(app.getHttpServer())
      .get("/probe/crash?token=s3cret")
      .set({ "x-request-id": "req-123", authorization: "s3cret", cookie: "session=s3cret" })
      .expect(500);
    await Sentry.flush();

    const events = sent.filter((envelope) => envelope.includes("could not mail"));
    expect(events).toHaveLength(1);
    expect(events[0]).toContain('"x-request-id":"req-123"');
    expect(events[0]).toContain("breadcrumb");
    expect(sent.join()).not.toMatch(/donor@example\.com|s3cret/);
    expect(sent.join()).not.toContain('"type":"log"');
  });

  it("does not report errors that are thrown on purpose", async () => {
    await request(app.getHttpServer()).get("/probe/unavailable").expect(503);
    await request(app.getHttpServer()).get("/probe/missing").expect(404);
    await Sentry.flush();

    expect(sent.filter((envelope) => envelope.includes('"exception"'))).toEqual([]);
  });
});
