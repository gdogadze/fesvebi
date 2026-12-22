import { sentryPrivacyOptions } from "@fesvebi/shared/sentry";
import * as Sentry from "@sentry/nestjs";
import { parseEnv } from "./common/config/env";

// Imported first in main.ts, because the SDK patches modules while they load.
Sentry.init({
  ...sentryPrivacyOptions,
  dsn: parseEnv(process.env).SENTRY_DSN,
  // Replaced by exitOnFatalError, which logs through the redacting logger.
  integrations: (defaults) =>
    defaults.filter(({ name }) => !["OnUncaughtException", "OnUnhandledRejection"].includes(name)),
});
