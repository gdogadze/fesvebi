import { createHash } from "node:crypto";

const REDACTED = "[REDACTED]";
const SENSITIVE_KEY = /(iban|authorization|cookie|publicname|token|secret|password)$/;
const EMAIL_KEY = /email$/;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const GEORGIAN_IBAN = /\bGE\d{2}\s?[A-Z]{2}(?:\s?\d){16}\b/gi;

/** Same email → same hash, so log lines can be correlated without revealing the address. */
function hashEmail(email: string): string {
  const digest = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  return `email:${digest.slice(0, 16)}`;
}

function redactText(text: string): string {
  return text.replace(EMAIL, hashEmail).replace(GEORGIAN_IBAN, REDACTED);
}

function redactField(key: string, value: unknown): unknown {
  const name = key.replace(/[-_]/g, "").toLowerCase();
  if (SENSITIVE_KEY.test(name)) return REDACTED;
  if (EMAIL_KEY.test(name) && typeof value === "string") return hashEmail(value);
  return redact(value);
}

/** Removes personal data and credentials from a JSON value, at any depth and inside strings. */
export function redact(value: unknown): unknown {
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map(redact);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => [key, redactField(key, field)]),
  );
}
