import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Client } from "pg";
import type { App } from "supertest/types";
import { inject } from "vitest";
import { AppModule } from "../src/app.module";
import { ENV } from "../src/common/config/config.module";
import { type Env, parseEnv } from "../src/common/config/env";
import { PrismaService } from "../src/common/prisma.service";
import { configureApp } from "../src/configure-app";

export interface TestApp {
  app: INestApplication<App>;
  prisma: PrismaService;
}

/**
 * Boots the real application for Supertest requests, on its own empty, fully migrated
 * database, so test files can run in parallel. Call `app.close()` when done.
 */
export async function createTestApp(overrides: Partial<Env> = {}): Promise<TestApp> {
  const DATABASE_URL = overrides.DATABASE_URL ?? (await createDatabase());
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue({ ...parseEnv({ DATABASE_URL }), ...overrides })
    .compile();
  const app = module.createNestApplication<INestApplication<App>>({ logger: false });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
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
