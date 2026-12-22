import "./instrument";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import { ENV } from "./common/config/config.module";
import type { Env } from "./common/config/env";
import { exitOnFatalError } from "./common/errors/exit-on-fatal-error";
import { configureApp } from "./configure-app";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);
  exitOnFatalError(logger);
  configureApp(app);
  await app.listen(app.get<Env>(ENV).PORT);
}

void bootstrap();
