import { Inject, Injectable, Logger } from "@nestjs/common";
import { z } from "zod";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 5_000;
/** Codes that blame the token. Any other code is a problem of ours or Cloudflare's. */
const TOKEN_ERROR_CODES = ["invalid-input-response", "timeout-or-duplicate"];

const verdictSchema = z.object({
  success: z.boolean(),
  "error-codes": z.array(z.string()).default([]),
});

/** Asks Cloudflare whether a Turnstile token is genuine. A token can be verified only once. */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Fails closed: without a clear "yes" from Cloudflare the answer is `false`. */
  async verify(token: string): Promise<boolean> {
    try {
      const { success, "error-codes": errorCodes } = await this.askCloudflare(token);
      if (!success && !errorCodes.every((code) => TOKEN_ERROR_CODES.includes(code))) {
        this.logger.error({ errorCodes }, "Turnstile could not verify a token");
      }
      return success;
    } catch (error) {
      this.logger.error(error);
      return false;
    }
  }

  private async askCloudflare(token: string) {
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: this.env.TURNSTILE_SECRET_KEY, response: token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return verdictSchema.parse(await response.json());
  }
}
