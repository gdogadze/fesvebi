import { randomUUID } from "node:crypto";
import type { INestApplication, Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Client } from "pg";
import type { App } from "supertest/types";
import { inject } from "vitest";
import { AppModule } from "../src/app.module";
import { ENV } from "../src/common/config/config.module";
import { type Env, parseEnv } from "../src/common/config/env";
import { PrismaService } from "../src/common/prisma.service";
import { TurnstileService } from "../src/common/turnstile/turnstile.service";
import { configureApp } from "../src/configure-app";
import { MAIL_TRANSPORT } from "../src/modules/notifications/mail-transport";
import { FakeMailTransport } from "./fake-mail-transport";
import { FakeTurnstileService } from "./fake-turnstile.service";
import { STORAGE_CREDENTIALS } from "./storage-credentials";

export const TEST_AUTH_SECRET = "test-only-secret-of-32-characters";
export const TEST_JOB_SECRET = "test-only-job-secret-of-32-or-more";

export interface TestApp {
  app: INestApplication<App>;
  prisma: PrismaService;
  /** Emails the application sent. Nothing leaves the process. */
  mail: FakeMailTransport;
}

/**
 * Boots the real application for Supertest requests, on its own empty, fully migrated
 * database, so test files can run in parallel. `probes` are test-only modules to add to it.
 * Call `app.close()` when done. A test that stores files passes the `env` of `createBuckets()`.
 */
export async function createTestApp(
  overrides: Partial<Env> = {},
  probes: Type[] = [],
): Promise<TestApp> {
  const DATABASE_URL = overrides.DATABASE_URL ?? (await createDatabase());
  const env = parseEnv({
    DATABASE_URL,
    BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
    BETTER_AUTH_URL: "http://localhost:3000",
    S3_ENDPOINT: inject("storageEndpoint"),
    S3_REGION: "us-east-1",
    S3_ACCESS_KEY: STORAGE_CREDENTIALS.accessKeyId,
    S3_SECRET_KEY: STORAGE_CREDENTIALS.secretAccessKey,
    S3_BUCKET_PUBLIC: "unused",
    S3_BUCKET_PRIVATE: "unused",
    PUBLIC_FILES_BASE_URL: "http://unused.invalid",
    SMTP_URL: "smtp://unused.invalid",
    EMAIL_FROM: "noreply@example.com",
    TURNSTILE_SECRET_KEY: "unused",
    WEB_REVALIDATE_URL: "http://unused.invalid",
    WEB_REVALIDATE_SECRET: "unused-unused-unused-unused-unused",
    JOB_SECRET: TEST_JOB_SECRET,
  });
  const mail = new FakeMailTransport();
  const module = await Test.createTestingModule({ imports: [AppModule, ...probes] })
    .overrideProvider(ENV)
    .useValue({ ...env, ...overrides })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mail)
    .overrideProvider(TurnstileService)
    .useClass(FakeTurnstileService)
    .compile();
  const app = module.createNestApplication<INestApplication<App>>({ logger: false });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService), mail };
}

async function createDatabase(): Promise<string> {
  const template = new URL(inject("templateDatabaseUrl"));
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  // A database cannot be copied while someone is connected to it, so connect to another one.
  const admin = new Client({ connectionString: withDatabase(template, "postgres") });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE ${name} TEMPLATE ${template.pathname.slice(1)}`);
  } finally {
    await admin.end();
  }
  return withDatabase(template, name);
}

function withDatabase(url: URL, name: string): string {
  const copy = new URL(url);
  copy.pathname = `/${name}`;
  return copy.toString();
}
