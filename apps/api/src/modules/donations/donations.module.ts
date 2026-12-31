import { Module } from "@nestjs/common";
import { RoundsModule } from "../rounds/rounds.module";
import { DonationsController } from "./donations.controller";
import { DonationsService } from "./donations.service";
import { MyPledgesController } from "./my-pledges.controller";
import { PledgesController } from "./pledges.controller";

@Module({
  imports: [RoundsModule],
  controllers: [DonationsController, MyPledgesController, PledgesController],
  providers: [DonationsService],
  exports: [DonationsService],
})
export class DonationsModule {}
