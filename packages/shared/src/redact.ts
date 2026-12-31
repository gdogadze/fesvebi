const REDACTED = "[REDACTED]";

/** Returns the text to show instead of an email address. */
type ReplaceEmail = (email: string) => string;

const SENSITIVE_NAMES =
  "iban|authorization|cookie|public[-_]?name|token|secret|password|api[-_]?key|signature|totp|backup[-_]?code|original[-_]?message|invitation[-_]?id|bank[-_]?transaction[-_]?ref";
const SENSITIVE_KEY = new RegExp(SENSITIVE_NAMES, "i");
const EMAIL_KEY = /email/i;

// Every repetition is bounded so that a long input cannot make matching slow.
// Prisma puts the query arguments, and the database's own message, after this line.
const PRISMA_DETAILS = /(Invalid `[^`]{1,200}` invocation)[\s\S]*?(?=\n\s+at |$)/g;
// Postgres quotes every value of a refused row, and they can contain anything.
const POSTGRES_ROW = /(Failing row contains )\([\s\S]*?(?=\n\s+at |$)/g;
// The same for the values of a duplicate key. Those of a composite one do not follow their names.
const POSTGRES_KEY = /(\bKey \([^)\n]{1,256}\)=)\([\s\S]*?(?=\n\s+at |$)/g;
const URL_PASSWORD = /(:\/\/[^\s:@/]{0,64}:)[^\s@/]{1,256}@/g;
const COOKIE_HEADER = /\b((?:set-)?cookie):[^\n]+/gi;
const AUTH_SCHEME = /\b(Bearer|Basic)\s{1,8}[^\s"',;]+/gi;
// Query strings and fragments can carry tokens under any name, so they are dropped completely.
const URL_QUERY =
  /(\b[a-z][a-z\d+.-]{0,20}:\/\/[^\s?#"'<>]{1,2048}|\/[\w./%~-]{0,512})[?#][^\s"'<>)]+/gi;
// The page of an invitation and the endpoints that cancel one have its token in the path. `%2F`
// when it is a callback of the login.
const INVITATION_PATH = /((?:\/|%2F)(?:invite|invitations)(?:\/|%2F))[\w-]{1,256}/gi;
// The ID of a guest's upload is the only proof that it is theirs. It is always a UUID, so
// `/files/presign` stays.
const FILE_PATH =
  /((?:files|incoming)(?:\/|%2F))[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/gi;
// `name: value`, `name=value`, JSON (also escaped) and Postgres' `Key ("name")=(value)`.
const ASSIGNMENT = String.raw`\\?["']?\)?\s{0,8}[=:]\s{0,8}`;
const QUOTED = String.raw`\\"[^"\\]{0,2048}\\"|"(?:[^"\\]|\\.){0,2048}"|'[^']{0,2048}'`;
// These contain spaces, so an unquoted one ends only at a delimiter.
const FREE_TEXT = new RegExp(
  String.raw`(public[-_]?name|bank[-_]?transaction[-_]?ref)${ASSIGNMENT}(?:${QUOTED}|[^,;&})\n]{1,512})`,
  "gi",
);
const SENSITIVE_ASSIGNMENT = new RegExp(
  String.raw`([\w-]{0,32}(?:${SENSITIVE_NAMES})[\w-]{0,32})${ASSIGNMENT}(?:${QUOTED}|[^\s&,;}"']+)`,
  "gi",
);
const EMAIL =
  /[\p{L}\p{N}._%+-]{1,64}(?:@|%40)(?:[\p{L}\p{N}-]{1,63}\.){1,8}(?:xn--[a-z0-9-]{1,59}|\p{L}[\p{L}\p{M}]{1,62})/giu;
const GEORGIAN_IBAN = /(?<![A-Z0-9])GE[\s-]?\d{2}[\s-]?[A-Z]{2}(?:[\s-]?\d){16}(?!\d)/gi;
const ANY_IBAN =
  /(?<![A-Z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?(?![A-Z0-9])/g;

function redactText(text: string, replaceEmail: ReplaceEmail): string {
  return text
    .replace(PRISMA_DETAILS, `$1 ${REDACTED}`)
    .replace(POSTGRES_ROW, `$1${REDACTED}`)
    .replace(POSTGRES_KEY, `$1${REDACTED}`)
    .replace(URL_PASSWORD, `$1${REDACTED}@`)
    .replace(URL_QUERY, `$1?${REDACTED}`)
    .replace(INVITATION_PATH, `$1${REDACTED}`)
    .replace(FILE_PATH, `$1${REDACTED}`)
    .replace(COOKIE_HEADER, `$1: ${REDACTED}`)
    .replace(AUTH_SCHEME, `$1 ${REDACTED}`)
    .replace(FREE_TEXT, `$1=${REDACTED}`)
    .replace(SENSITIVE_ASSIGNMENT, `$1=${REDACTED}`)
    .replace(EMAIL, (email) => replaceEmail(email))
    .replace(GEORGIAN_IBAN, REDACTED)
    .replace(ANY_IBAN, REDACTED);
}

function redactField(key: string, value: unknown, replaceEmail: ReplaceEmail): unknown {
  if (SENSITIVE_KEY.test(key)) return REDACTED;
  if (EMAIL_KEY.test(key) && typeof value === "string") return replaceEmail(value);
  return redact(value, replaceEmail);
}

/**
 * Removes personal data and credentials from a JSON value, at any depth and inside strings.
 * The one rule for everything that leaves the app for monitoring: logs and Sentry events.
 */
export function redact(value: unknown, replaceEmail: ReplaceEmail = () => REDACTED): unknown {
  if (typeof value === "string") return redactText(value, replaceEmail);
  if (Array.isArray(value)) return value.map((item) => redact(item, replaceEmail));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => [
      redactText(key, replaceEmail),
      redactField(key, field, replaceEmail),
    ]),
  );
}
