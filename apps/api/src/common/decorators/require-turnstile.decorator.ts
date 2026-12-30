import { TURNSTILE_TOKEN_HEADER } from "@fesvebi/shared/turnstile";
import { applyDecorators, UseGuards } from "@nestjs/common";
import { ApiHeader } from "@nestjs/swagger";
import { GuestTurnstileGuard, TurnstileGuard } from "../turnstile/turnstile.guard";

/**
 * Lets a request through only with a valid Turnstile token in the `X-Turnstile-Token` header.
 * Otherwise the answer is 403 `TURNSTILE_FAILED`, also when Cloudflare cannot be reached.
 */
export function RequireTurnstile() {
  return applyDecorators(
    UseGuards(TurnstileGuard),
    ApiHeader({ name: TURNSTILE_TOKEN_HEADER, required: true }),
  );
}

/** The same, but only for requests without a session. The endpoint has to be `@OptionalSession()`. */
export function RequireTurnstileFromGuests() {
  return applyDecorators(
    UseGuards(GuestTurnstileGuard),
    ApiHeader({ name: TURNSTILE_TOKEN_HEADER, required: false }),
  );
}
