import { Module } from "@nestjs/common";
import { LedgerModule } from "../ledger/ledger.module";
import { RoundsModule } from "../rounds/rounds.module";
import { DonationsController } from "./donations.controller";
import { DonationsService } from "./donations.service";
import { MyPledgesController } from "./my-pledges.controller";
import { PledgesController } from "./pledges.controller";
import { SchoolPledgesController } from "./school-pledges.controller";
import { SchoolPledgesService } from "./school-pledges.service";

@Module({
  imports: [LedgerModule, RoundsModule],
  controllers: [
    DonationsController,
    MyPledgesController,
    PledgesController,
    SchoolPledgesController,
  ],
  providers: [DonationsService, SchoolPledgesService],
  exports: [DonationsService],
})
export class DonationsModule {}
