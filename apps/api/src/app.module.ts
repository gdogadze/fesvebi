import { Module } from "@nestjs/common";
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { LoggerModule } from "nestjs-pino";
import { ZodSerializerInterceptor, ZodValidationPipe } from "nestjs-zod";
import { ConfigModule } from "./common/config/config.module";
import { AllExceptionsFilter } from "./common/errors/all-exceptions.filter";
import { loggerOptions } from "./common/logging/logger-options";
import { PrismaModule } from "./common/prisma.module";
import { HealthModule } from "./modules/health/health.module";
import { TmpSentryTestController } from "./tmp-sentry-test.controller";

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRoot({ pinoHttp: loggerOptions }),
    PrismaModule,
    HealthModule,
  ],
  controllers: [TmpSentryTestController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
  ],
})
export class AppModule {}
