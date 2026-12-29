import { Global, Module } from "@nestjs/common";
import { TurnstileService } from "./turnstile.service";

/** Global, so that `@RequireTurnstile()` works in every module without an import. */
@Global()
@Module({
  providers: [TurnstileService],
  exports: [TurnstileService],
})
export class TurnstileModule {}
