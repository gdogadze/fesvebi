import { Controller, Get } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";

// TEMPORARY: proves that staging errors reach Sentry. Removed before this branch is merged.
@ApiExcludeController()
@Controller("tmp-sentry-test")
export class TmpSentryTestController {
  @Get()
  crash() {
    throw new Error("Staging API test error");
  }
}
