import { z } from "zod";

/** What the login form sends to get a sign-in link. */
export const magicLinkRequestSchema = z.object({ email: z.email() });

/** The error code of an operator endpoint when the session has not passed the second factor. */
export const TWO_FACTOR_REQUIRED = "TWO_FACTOR_REQUIRED";

const withoutSpaces = z.string().transform((value) => value.replaceAll(/\s/g, ""));

/** A code from the authenticator app. Apps show it with a space in the middle. */
export const totpCodeSchema = z.object({
  code: withoutSpaces.pipe(z.string().regex(/^\d{6}$/)),
});

/** One of the codes that replace the authenticator app, each of them once: `aB3dE-5fGh1`. */
export const backupCodeSchema = z.object({
  code: withoutSpaces.pipe(z.string().regex(/^[a-z\d]{5}-[a-z\d]{5}$/i)),
});
