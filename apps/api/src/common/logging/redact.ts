import { createHash } from "node:crypto";

const REDACTED = "[REDACTED]";

const SENSITIVE_NAMES =
  "iban|authorization|cookie|public[-_]?name|token|secret|password|api[-_]?key|signature|original[-_]?message";
const SENSITIVE_KEY = new RegExp(SENSITIVE_NAMES, "i");
const EMAIL_KEY = /email/i;

// Every repetition is bounded so that a long input cannot make matching slow.
// Prisma puts the query arguments, and the database's own message, after this line.
const PRISMA_DETAILS = /(Invalid `[^`]{1,200}` invocation)[\s\S]*?(?=\n\s+at |$)/g;
const URL_PASSWORD = /(:\/\/[^\s:@/]{0,64}:)[^\s@/]{1,256}@/g;
const COOKIE_HEADER = /\b((?:set-)?cookie):[^\n]+/gi;
const AUTH_SCHEME = /\b(Bearer|Basic)\s{1,8}[^\s"',;]+/gi;
const SENSITIVE_ASSIGNMENT = new RegExp(
  `([\\w-]{0,32}(?:${SENSITIVE_NAMES})[\\w-]{0,32})["']?\\s{0,8}[=:]\\s{0,8}("[^"]*"|'[^']*'|[^\\s&,;}"']+)`,
  "gi",
);
const EMAIL =
  /[\p{L}\p{N}._%+-]{1,64}(?:@|%40)(?:[\p{L}\p{N}-]{1,63}\.){1,8}(?:xn--[a-z0-9-]{1,59}|\p{L}[\p{L}\p{M}]{1,62})/giu;
const GEORGIAN_IBAN = /(?<![A-Z0-9])GE[\s-]?\d{2}[\s-]?[A-Z]{2}(?:[\s-]?\d){16}(?!\d)/gi;
const ANY_IBAN =
  /(?<![A-Z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?(?![A-Z0-9])/g;

/** Same email → same hash, so log lines can be correlated without revealing the address. */
function hashEmail(email: string): string {
  const digest = createHash("sha256")
    .update(email.trim().replace(/%40/, "@").toLowerCase())
    .digest("hex");
  return `email:${digest.slice(0, 16)}`;
}

function redactText(text: string): string {
  return text
    .replace(PRISMA_DETAILS, `$1 ${REDACTED}`)
    .replace(URL_PASSWORD, `$1${REDACTED}@`)
    .replace(COOKIE_HEADER, `$1: ${REDACTED}`)
    .replace(AUTH_SCHEME, `$1 ${REDACTED}`)
    .replace(SENSITIVE_ASSIGNMENT, `$1=${REDACTED}`)
    .replace(EMAIL, hashEmail)
    .replace(GEORGIAN_IBAN, REDACTED)
    .replace(ANY_IBAN, REDACTED);
}

function redactField(key: string, value: unknown): unknown {
  if (SENSITIVE_KEY.test(key)) return REDACTED;
  if (EMAIL_KEY.test(key) && typeof value === "string") return hashEmail(value);
  return redact(value);
}

/** Removes personal data and credentials from a JSON value, at any depth and inside strings. */
export function redact(value: unknown): unknown {
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map(redact);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => [redactText(key), redactField(key, field)]),
  );
}
