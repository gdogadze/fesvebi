import "./instrument";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import { exitOnFatalError } from "./common/errors/exit-on-fatal-error";
import { runCommand } from "./run-command";

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error"] });
  const logger = app.get(Logger);
  app.useLogger(logger);
  // A database error can carry the email address, so it goes through the redacting logger.
  exitOnFatalError(logger);
  process.exitCode = await runCommand(app, process.argv.slice(2));
  await app.close();
}

void main();
