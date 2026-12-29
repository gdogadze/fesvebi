import type { TurnstileService } from "../src/common/turnstile/turnstile.service";

/** Accepts one known token instead of asking Cloudflare. */
export class FakeTurnstileService implements Pick<TurnstileService, "verify"> {
  static readonly VALID_TOKEN = "valid-turnstile-token";

  verify(token: string): Promise<boolean> {
    return Promise.resolve(token === FakeTurnstileService.VALID_TOKEN);
  }
}
