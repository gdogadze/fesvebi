import { sentryPrivacyOptions } from "@fesvebi/shared/sentry";

/** Errors only: no tracing, session replay or feedback widget. */
export const sentryOptions = {
  ...sentryPrivacyOptions,
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
};
