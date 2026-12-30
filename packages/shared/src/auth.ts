import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** The error code of a password sign-in after too many wrong passwords. */
export const TOO_MANY_PASSWORD_ATTEMPTS = "TOO_MANY_PASSWORD_ATTEMPTS";

/** What the user gives to get a link by email, for example to choose a new password. */
export const emailRequestSchema = z.object({ email: z.email() });

/** Any password is accepted here: the rules for a new one may change after it was chosen. */
export const passwordSignInSchema = emailRequestSchema.extend({ password: z.string().min(1) });

/** Length is the only rule: required digits or symbols make passwords easier to guess, not harder. */
export const newPasswordSchema = z.object({
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});

export const passwordSignUpSchema = emailRequestSchema.extend(newPasswordSchema.shape);

/** What a member may do in a school. */
export const schoolRoleSchema = z.enum(["SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT"]);
export type SchoolRole = z.infer<typeof schoolRoleSchema>;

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
