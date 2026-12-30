import { Module } from "@nestjs/common";
import { FilesModule } from "../files/files.module";
import { SchoolApplicationsController } from "./school-applications.controller";
import { SchoolApplicationsService } from "./school-applications.service";

@Module({
  imports: [FilesModule],
  controllers: [SchoolApplicationsController],
  providers: [SchoolApplicationsService],
})
export class OnboardingModule {}
