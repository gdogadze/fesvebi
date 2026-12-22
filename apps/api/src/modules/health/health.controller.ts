import { Controller, Get } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { HealthDto } from "./dto/health.dto";

@Controller("health")
export class HealthController {
  @Get()
  @ZodResponse({ status: 200, type: HealthDto })
  check() {
    return { status: "ok" as const };
  }
}
