import type { LoggerService } from "@nestjs/common";
import * as Sentry from "@sentry/nestjs";

const FLUSH_TIMEOUT_MS = 2_000;

/**
 * Reports a crash and exits. Without this Node prints the raw error, personal data included.
 * Unhandled promise rejections arrive here too: Node raises them as uncaught exceptions.
 */
export function exitOnFatalError(logger: LoggerService): void {
  process.on("uncaughtException", (error) => {
    logger.error(error);
    Sentry.captureException(error);
    void Sentry.close(FLUSH_TIMEOUT_MS).finally(() => process.exit(1));
  });
}
