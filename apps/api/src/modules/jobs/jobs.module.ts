import { Module } from "@nestjs/common";
import { DonationsModule } from "../donations/donations.module";
import { RoundsModule } from "../rounds/rounds.module";
import { JobsController } from "./jobs.controller";
import { JobsService } from "./jobs.service";

@Module({
  imports: [DonationsModule, RoundsModule],
  controllers: [JobsController],
  providers: [JobsService],
})
export class JobsModule {}
