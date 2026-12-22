import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "prisma/config";

const localEnv = path.join(import.meta.dirname, "../../.env");
if (existsSync(localEnv)) process.loadEnvFile(localEnv);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Empty when unset, because `prisma generate` runs in builds that have no database.
  datasource: { url: process.env.DIRECT_URL ?? "" },
});
