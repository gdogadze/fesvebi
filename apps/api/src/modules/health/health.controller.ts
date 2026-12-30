import { Controller, Get } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { Public } from "../../common/decorators/public.decorator";
import { HealthDto } from "./dto/health.dto";
import { HealthService } from "./health.service";

@Public()
@Controller("health")
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ZodResponse({ status: 200, type: HealthDto })
  async check() {
    await this.health.assertDatabaseReachable();
    return { status: "ok" as const };
  }
}
