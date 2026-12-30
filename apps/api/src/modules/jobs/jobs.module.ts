import { Module } from "@nestjs/common";
import { RoundsModule } from "../rounds/rounds.module";
import { JobsController } from "./jobs.controller";
import { JobsService } from "./jobs.service";

@Module({
  imports: [RoundsModule],
  controllers: [JobsController],
  providers: [JobsService],
})
export class JobsModule {}
