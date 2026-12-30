import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { FilesModule } from "../files/files.module";
import { ApplicationReviewService } from "./application-review.service";
import { OperatorApplicationsController } from "./operator-applications.controller";
import { OperatorSuggestionsController } from "./operator-suggestions.controller";
import { SchoolApplicationsController } from "./school-applications.controller";
import { SchoolApplicationsService } from "./school-applications.service";
import { SchoolSuggestionsController } from "./school-suggestions.controller";
import { SchoolSuggestionsService } from "./school-suggestions.service";

@Module({
  imports: [AuditModule, AuthModule, FilesModule],
  controllers: [
    SchoolApplicationsController,
    OperatorApplicationsController,
    SchoolSuggestionsController,
    OperatorSuggestionsController,
  ],
  providers: [SchoolApplicationsService, ApplicationReviewService, SchoolSuggestionsService],
})
export class OnboardingModule {}
