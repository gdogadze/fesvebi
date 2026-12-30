import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { FilesModule } from "../files/files.module";
import { SchoolProfileController } from "./school-profile.controller";
import { SchoolProfileService } from "./school-profile.service";

@Module({
  imports: [AuditModule, FilesModule],
  controllers: [SchoolProfileController],
  providers: [SchoolProfileService],
})
export class SchoolsModule {}
