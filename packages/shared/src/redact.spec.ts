import { describe, expect, it } from "vitest";
import { redact } from "./redact.js";

const FILE_ID = "39864497-596a-4fa4-9c06-6b88788ce910";

const SHORT_LENGTH = 5_000;
const LENGTH_RATIO = 8;
/** Halfway between a time that grows 8 times and one that grows 64 times, on a scale of ratios. */
const MAX_TIME_RATIO = 22;
const NOISE_MS = 5;
const ATTEMPTS = 5;

/**
 * Compares a text with one eight times as long, so the speed of the machine does not matter. It
 * measures the processor time of this thread, which does not run while other programs do. The
 * processor can still change its speed between two runs, but not the same way in every attempt.
 */
function staysLinear(work: (text: string) => unknown, part: string): boolean {
  const cpuTime = (length: number) => {
    const text = part.repeat(length / part.length);
    const start = process.threadCpuUsage();
    work(text);
    const { user, system } = process.threadCpuUsage(start);
    return (user + system) / 1_000;
  };
  cpuTime(SHORT_LENGTH); // Warms up.
  return Array.from({ length: ATTEMPTS }).some(() => {
    const short = Math.min(...Array.from({ length: 3 }, () => cpuTime(SHORT_LENGTH)));
    return cpuTime(SHORT_LENGTH * LENGTH_RATIO) < short * MAX_TIME_RATIO + NOISE_MS;
  });
}

describe("redact", () => {
  it.each([
    "iban",
    "ibanNumber",
    "authorization",
    "cookie",
    "cookies",
    "set-cookie",
    "publicName",
    "public_name",
    "statusToken",
    "tokenHash",
    "x-api-key",
    "totpURI",
    "backupCodes",
    "invitationId",
    "bankTransactionRef",
  ])("hides %s at any depth", (key) => {
    expect(redact({ a: [{ [key]: "value" }] })).toEqual({ a: [{ [key]: "[REDACTED]" }] });
  });

  it.each(["email", "donorEmail", "emailAddress", "EMAIL"])("hides %s", (key) => {
    expect(redact({ [key]: "donor@example.com" })).toEqual({ [key]: "[REDACTED]" });
  });

  it("lets the caller choose what replaces an email", () => {
    const value = { email: "a@example.com", list: ["to b@example.com"] };
    expect(redact(value, (email) => `<${email.length}>`)).toEqual({
      email: "<13>",
      list: ["to <13>"],
    });
  });

  it.each([
    ["an email", "sent to donor@example.com", "donor"],
    ["a URL-encoded email", "/x/donor%40example.com", "donor"],
    ["an email with a punycode domain", "to donor@example.xn--node", "donor"],
    ["an email with a combining mark", "to donor@example.भारत", "donor"],
    ["a database password", "postgresql://app:s3cret!pw@localhost:5432/db", "s3cret"],
    [
      "Prisma query arguments",
      'Error: Invalid `prisma.pledge.create()` invocation:\n\n{ data: { name: { set: "s3cret" } } }\n\nUnknown field',
      "s3cret",
    ],
    ["a compact IBAN", "from GE29NB0000000101904917.", "0101"],
    ["a grouped IBAN", "from GE29 NB00 0000 0101 9049 17", "0101"],
    ["a dashed IBAN", "from ge29-nb00-0000-0101-9049-17", "0101"],
    ["a foreign IBAN", "from DE89370400440532013000", "0532"],
    ["a bearer token", "failed: Bearer s3cret", "s3cret"],
    ["an authorization header", "Authorization: Basic s3cret", "s3cret"],
    ["every cookie of a header", "Cookie: a=b; session=s3cret", "s3cret"],
    ["a query parameter", "GET /verify?token=s3cret&a=1", "s3cret"],
    ["the query of a URL", "at https://x.ge/pledges/ABC?t=s3cret:1:2", "s3cret"],
    ["the fragment of a URL", "https://x.ge/login#code=s3cret", "s3cret"],
    ["the secret of an authenticator app", "otpauth://totp/Fesvebi:x?secret=s3cret", "s3cret"],
    ["the query of a path", "GET /pledges/ABC?t=s3cret", "s3cret"],
    ["an unquoted name", "publicName=Test S3cret, ok", "S3cret"],
    ["an unquoted bank transaction", "bankTransactionRef=TX 1 S3cret, ok", "S3cret"],
    ["a name in escaped JSON", '{\\"publicName\\":\\"Test S3cret\\"}', "S3cret"],
    ["a name in a Postgres message", 'Key ("publicName")=(Test S3cret) exists', "S3cret"],
    ["a refused Postgres row", "Failing row contains (1, a) b\n, S3cret).", "S3cret"],
    ["a token in escaped JSON", '{\\"token\\":\\"s3cret\\"}', "s3cret"],
    ["the token of an invitation", "at https://x.ge/invite/s3cret-A1", "s3cret"],
    ["the token of a cancelled invitation", "/api/v1/school/invitations/s3cret-A1", "s3cret"],
    ["the token of an encoded invitation path", "to %2Finvite%2Fs3cret", "s3cret"],
    ["the ID of an uploaded file", `POST /api/v1/files/${FILE_ID}/complete`, FILE_ID],
    ["the ID of an upload in the storage", `NoSuchKey: incoming/${FILE_ID}`, FILE_ID],
    ["the ID of an encoded file path", `to %2Ffiles%2F${FILE_ID}`, FILE_ID],
    ["the ID of an invitation", '{"invitationId":"s3cret"}', "s3cret"],
    [
      "the bank transaction in a Postgres message",
      'Key ("recipientId", "bankTransactionRef")=(a, s3cret) already exists',
      "s3cret",
    ],
    ["the query of the home page", "GET /?t=s3cret", "s3cret"],
    ["a quoted value with a backslash", String.raw`{"password":"a\\s3cret"}`, "s3cret"],
    ["a quoted value with an escaped quote", String.raw`{"token":"a\"s3cret"}`, "s3cret"],
    ["a JSON body", '{"publicName":"s3cret name"}', "s3cret"],
    ["an object literal", "data: { publicName: 's3cret name' }", "s3cret"],
  ])("removes %s from text", (_name, text, sensitive) => {
    expect(redact(text)).not.toContain(sensitive);
    expect(redact(text)).toContain("[REDACTED]");
  });

  it("keeps the stack trace of a Prisma error", () => {
    const stack = "Invalid `prisma.a.b()` invocation:\n{ x: 1 }\n    at run (file.js:1:2)";
    expect(redact(stack)).toBe(
      "Invalid `prisma.a.b()` invocation [REDACTED]\n    at run (file.js:1:2)",
    );
  });

  it("removes an email used as an object key", () => {
    expect(JSON.stringify(redact({ "donor@example.com": 1 }))).not.toContain("donor");
  });

  it.each(["a", "/a", "public-name", "a://", '"', 'token="', "\\\\", "Key ("])(
    "takes time in step with the length of a long run of %j",
    (part) => expect(staysLinear(redact, part)).toBe(true),
    60_000,
  );

  it("would notice a pattern whose time grows with the square of the length", () => {
    expect(staysLinear((text) => text.replace(/a+b/g, ""), "a")).toBe(false);
  }, 60_000);

  it("keeps everything else", () => {
    const value = {
      status: 200,
      ok: true,
      nothing: null,
      path: "/api/v1/schools",
      presign: "/api/v1/files/presign",
      stack: "at log (/node_modules/.pnpm/pino-http@11.0.0/node_modules/pino-http/logger.js:1)",
      requestId: "39864497-596a-4fa4-9c06-6b88788ce910",
    };
    expect(redact(value)).toEqual(value);
  });
});
