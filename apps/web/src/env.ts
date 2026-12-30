import { originSchema } from "@fesvebi/shared/origin";
import { z } from "zod";

const envSchema = z.object({
  API_INTERNAL_URL: originSchema,
  NEXT_PUBLIC_SITE_URL: originSchema,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
  /** The same value as `WEB_REVALIDATE_SECRET` of the API. */
  REVALIDATE_SECRET: z.string().min(32),
  /** Empty or missing turns error reporting off. */
  NEXT_PUBLIC_SENTRY_DSN: z.preprocess((value) => value || undefined, z.url().optional()),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
