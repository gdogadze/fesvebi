import { originSchema } from "@fesvebi/shared/origin";
import { z } from "zod";

/** An empty variable counts as not set. */
function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => value || undefined, schema.optional());
}

const envSchema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    /** Signs the cookies and encrypts the OAuth state. */
    BETTER_AUTH_SECRET: z.string().min(32),
    /** Origin of the web app, not of this API: sign-in links and OAuth callbacks go through its rewrites. */
    BETTER_AUTH_URL: originSchema,
    /** Without the pair, signing in with Google is off. */
    GOOGLE_CLIENT_ID: optional(z.string()),
    GOOGLE_CLIENT_SECRET: optional(z.string()),
    /** MinIO and Supabase Storage differ only in these values. */
    S3_ENDPOINT: z.url({ protocol: /^https?$/ }),
    S3_REGION: z.string().min(1),
    S3_ACCESS_KEY: z.string().min(1),
    S3_SECRET_KEY: z.string().min(1),
    S3_BUCKET_PUBLIC: z.string().min(1),
    S3_BUCKET_PRIVATE: z.string().min(1),
    /** What comes before the key in the URL of a public file. */
    PUBLIC_FILES_BASE_URL: z
      .url({ protocol: /^https?$/ })
      .transform((url) => url.replace(/\/$/, "")),
    /** Resend sends the email when its key is set, otherwise the SMTP server does. */
    RESEND_API_KEY: optional(z.string()),
    SMTP_URL: optional(z.url({ protocol: /^smtps?$/ })),
    EMAIL_FROM: z.email(),
    TURNSTILE_SECRET_KEY: z.string().min(1),
    /** `/api/revalidate` of the web app, which refreshes its cached public pages. */
    WEB_REVALIDATE_URL: z.url({ protocol: /^https?$/ }),
    /** The same value as `REVALIDATE_SECRET` of the web app. */
    WEB_REVALIDATE_SECRET: z.string().min(32),
    /** The scheduled workflow sends it to `/internal/jobs/tick`. */
    JOB_SECRET: z.string().min(32),
    /** Empty or missing turns error reporting off. */
    SENTRY_DSN: optional(z.url()),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  })
  .refine(({ RESEND_API_KEY, SMTP_URL }) => RESEND_API_KEY || SMTP_URL, {
    error: "Set RESEND_API_KEY or SMTP_URL",
  })
  .refine((env) => Boolean(env.GOOGLE_CLIENT_ID) === Boolean(env.GOOGLE_CLIENT_SECRET), {
    error: "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither",
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
