import { execFileSync } from "node:child_process";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext {
    /** Migrated database that every test database is copied from. */
    templateDatabaseUrl: string;
  }
}

/** Starts one Postgres for the whole run and applies all migrations to it once. */
export default async function setup(project: TestProject): Promise<() => Promise<unknown>> {
  // Same image as docker-compose.yml.
  const container = await new PostgreSqlContainer("postgres:17.12-alpine")
    .withDatabase("template")
    .start();
  const templateDatabaseUrl = container.getConnectionUri();
  execFileSync("pnpm", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DIRECT_URL: templateDatabaseUrl },
    stdio: "pipe",
  });
  project.provide("templateDatabaseUrl", templateDatabaseUrl);
  return () => container.stop();
}
