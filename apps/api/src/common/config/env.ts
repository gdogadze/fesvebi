import { z } from "zod";

/** An empty variable counts as not set. */
function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => value || undefined, schema.optional());
}

const envSchema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    /** Resend sends the email when its key is set, otherwise the SMTP server does. */
    RESEND_API_KEY: optional(z.string()),
    SMTP_URL: optional(z.url({ protocol: /^smtps?$/ })),
    EMAIL_FROM: z.email(),
    TURNSTILE_SECRET_KEY: z.string().min(1),
    /** Empty or missing turns error reporting off. */
    SENTRY_DSN: optional(z.url()),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  })
  .refine(({ RESEND_API_KEY, SMTP_URL }) => RESEND_API_KEY || SMTP_URL, {
    error: "Set RESEND_API_KEY or SMTP_URL",
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
