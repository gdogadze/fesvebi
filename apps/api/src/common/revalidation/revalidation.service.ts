import type { Revalidation } from "@fesvebi/shared/revalidation";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";

const TIMEOUT_MS = 10_000;

/** Tells the web app which public pages are out of date. */
@Injectable()
export class RevalidationService {
  private readonly logger = new Logger(RevalidationService.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Never rejects: the change is already saved, so a failure is only logged. */
  async revalidate(tags: string[]): Promise<void> {
    try {
      const response = await fetch(this.env.WEB_REVALIDATE_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.env.WEB_REVALIDATE_SECRET}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tags } satisfies Revalidation),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`The web app answered ${response.status}`);
    } catch (error) {
      this.logger.error({ tags, err: error }, "Pages were not revalidated");
    }
  }
}
