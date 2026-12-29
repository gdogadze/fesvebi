import { z } from "zod";

const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine(
    (url) => URL.canParse(url) && new URL(url).origin === url,
    "must be an origin without a path",
  );

const envSchema = z.object({
  API_INTERNAL_URL: originSchema,
  NEXT_PUBLIC_SITE_URL: originSchema,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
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
