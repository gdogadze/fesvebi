import "reflect-metadata";
import { writeFile } from "node:fs/promises";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { createOpenApiDocument } from "./common/openapi";
import { configureApp } from "./configure-app";

/** Writes the API contract to a file without listening or connecting to the database. */
async function writeOpenApi(target: string | undefined): Promise<void> {
  if (!target) throw new Error("Usage: node dist/write-openapi.js <file>");
  const app = await NestFactory.create(AppModule, { logger: ["error"] });
  configureApp(app);
  await app.init();
  await writeFile(target, `${JSON.stringify(createOpenApiDocument(app), null, 2)}\n`);
  await app.close();
}

void writeOpenApi(process.argv[2]);
