import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { FilesModule } from "../files/files.module";
import { OperatorSchoolsController } from "./operator-schools.controller";
import { OperatorSchoolsService } from "./operator-schools.service";
import { SchoolMembersController } from "./school-members.controller";
import { SchoolMembersService } from "./school-members.service";
import { SchoolProfileController } from "./school-profile.controller";
import { SchoolProfileService } from "./school-profile.service";

@Module({
  imports: [AuditModule, AuthModule, FilesModule],
  controllers: [OperatorSchoolsController, SchoolMembersController, SchoolProfileController],
  providers: [OperatorSchoolsService, SchoolMembersService, SchoolProfileService],
})
export class SchoolsModule {}
