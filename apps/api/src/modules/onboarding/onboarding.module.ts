import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { FilesModule } from "../files/files.module";
import { ApplicationReviewService } from "./application-review.service";
import { OperatorApplicationsController } from "./operator-applications.controller";
import { SchoolApplicationsController } from "./school-applications.controller";
import { SchoolApplicationsService } from "./school-applications.service";

@Module({
  imports: [AuditModule, AuthModule, FilesModule],
  controllers: [SchoolApplicationsController, OperatorApplicationsController],
  providers: [SchoolApplicationsService, ApplicationReviewService],
})
export class OnboardingModule {}
