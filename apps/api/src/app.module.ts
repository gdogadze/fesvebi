import { Module } from "@nestjs/common";
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { LoggerModule } from "nestjs-pino";
import { ZodSerializerInterceptor, ZodValidationPipe } from "nestjs-zod";
import { ConfigModule } from "./common/config/config.module";
import { AllExceptionsFilter } from "./common/errors/all-exceptions.filter";
import { loggerOptions } from "./common/logging/logger-options";
import { PrismaModule } from "./common/prisma.module";
import { RevalidationModule } from "./common/revalidation/revalidation.module";
import { TurnstileModule } from "./common/turnstile/turnstile.module";
import { AuditModule } from "./modules/audit/audit.module";
import { AuthModule } from "./modules/auth/auth.module";
import { DonationsModule } from "./modules/donations/donations.module";
import { FilesModule } from "./modules/files/files.module";
import { HealthModule } from "./modules/health/health.module";
import { JobsModule } from "./modules/jobs/jobs.module";
import { LedgerModule } from "./modules/ledger/ledger.module";
import { MunicipalitiesModule } from "./modules/municipalities/municipalities.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { OnboardingModule } from "./modules/onboarding/onboarding.module";
import { RoundsModule } from "./modules/rounds/rounds.module";
import { SchoolsModule } from "./modules/schools/schools.module";

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRoot({ pinoHttp: loggerOptions }),
    EventEmitterModule.forRoot(),
    PrismaModule,
    RevalidationModule,
    TurnstileModule,
    AuditModule,
    AuthModule,
    DonationsModule,
    FilesModule,
    HealthModule,
    JobsModule,
    LedgerModule,
    MunicipalitiesModule,
    NotificationsModule,
    OnboardingModule,
    RoundsModule,
    SchoolsModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
  ],
})
export class AppModule {}
