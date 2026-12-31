import { Module } from "@nestjs/common";
import { Clock } from "../../common/clock";
import { AuditModule } from "../audit/audit.module";
import { LedgerModule } from "../ledger/ledger.module";
import { OperatorRoundsController } from "./operator-rounds.controller";
import { ProgramsService } from "./programs.service";
import { RoundsController } from "./rounds.controller";
import { RoundsService } from "./rounds.service";
import { SchoolProgramsController } from "./school-programs.controller";
import { SchoolRoundsController } from "./school-rounds.controller";

@Module({
  imports: [AuditModule, LedgerModule],
  controllers: [
    OperatorRoundsController,
    RoundsController,
    SchoolProgramsController,
    SchoolRoundsController,
  ],
  providers: [Clock, ProgramsService, RoundsService],
  // One clock for all modules, so that a test replaces it once.
  exports: [Clock, RoundsService],
})
export class RoundsModule {}
