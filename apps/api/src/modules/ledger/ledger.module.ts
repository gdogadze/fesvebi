import { Module } from "@nestjs/common";
import { Clock } from "../../common/clock";
import { AuditModule } from "../audit/audit.module";
import { LedgerController } from "./ledger.controller";
import { LedgerRepository } from "./ledger.repository";
import { LedgerService } from "./ledger.service";

@Module({
  imports: [AuditModule],
  controllers: [LedgerController],
  providers: [Clock, LedgerRepository, LedgerService],
  // One clock for all modules, so that a test replaces it once.
  exports: [Clock, LedgerService],
})
export class LedgerModule {}
