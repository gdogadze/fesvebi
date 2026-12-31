import { Module } from "@nestjs/common";
import { RoundsModule } from "../rounds/rounds.module";
import { DonationsController } from "./donations.controller";
import { DonationsService } from "./donations.service";

@Module({
  imports: [RoundsModule],
  controllers: [DonationsController],
  providers: [DonationsService],
})
export class DonationsModule {}
