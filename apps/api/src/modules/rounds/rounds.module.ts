import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { ProgramsService } from "./programs.service";
import { RoundsService } from "./rounds.service";
import { SchoolProgramsController } from "./school-programs.controller";
import { SchoolRoundsController } from "./school-rounds.controller";

@Module({
  imports: [AuditModule],
  controllers: [SchoolProgramsController, SchoolRoundsController],
  providers: [ProgramsService, RoundsService],
})
export class RoundsModule {}
