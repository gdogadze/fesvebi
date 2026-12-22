import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

export function register(): void {
  Sentry.init(sentryOptions);
}

/** Reports errors from Server Components and route handlers. */
export const onRequestError = Sentry.captureRequestError;
