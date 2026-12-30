import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { FilesModule } from "../files/files.module";
import { RoundsModule } from "../rounds/rounds.module";
import { OperatorRecipientsController } from "./operator-recipients.controller";
import { OperatorSchoolsController } from "./operator-schools.controller";
import { OperatorSchoolsService } from "./operator-schools.service";
import { RecipientsService } from "./recipients.service";
import { SchoolMembersController } from "./school-members.controller";
import { SchoolMembersService } from "./school-members.service";
import { SchoolProfileController } from "./school-profile.controller";
import { SchoolProfileService } from "./school-profile.service";
import { SchoolRecipientsController } from "./school-recipients.controller";
import { SchoolsController } from "./schools.controller";
import { SchoolsService } from "./schools.service";

@Module({
  imports: [AuditModule, AuthModule, FilesModule, RoundsModule],
  controllers: [
    OperatorRecipientsController,
    OperatorSchoolsController,
    SchoolMembersController,
    SchoolProfileController,
    SchoolRecipientsController,
    SchoolsController,
  ],
  providers: [
    OperatorSchoolsService,
    RecipientsService,
    SchoolMembersService,
    SchoolProfileService,
    SchoolsService,
  ],
})
export class SchoolsModule {}
