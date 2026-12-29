import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const required = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/db",
  SMTP_URL: "smtp://localhost:1025",
  EMAIL_FROM: "noreply@example.com",
  TURNSTILE_SECRET_KEY: "test-secret-key",
};

describe("parseEnv", () => {
  it("applies defaults", () => {
    expect(parseEnv(required)).toEqual({ ...required, PORT: 4000 });
  });

  it("converts numeric values", () => {
    expect(parseEnv({ ...required, PORT: "8080" })).toMatchObject({ PORT: 8080 });
  });

  it.each([undefined, "", "localhost", "mysql://localhost/db"])(
    "rejects DATABASE_URL %j",
    (url) => {
      expect(() => parseEnv({ ...required, DATABASE_URL: url })).toThrow(/DATABASE_URL/);
    },
  );

  it("treats an empty SENTRY_DSN as not set and rejects an invalid one", () => {
    expect(parseEnv({ ...required, SENTRY_DSN: "" }).SENTRY_DSN).toBeUndefined();
    expect(() => parseEnv({ ...required, SENTRY_DSN: "nope" })).toThrow(/SENTRY_DSN/);
  });

  it.each([undefined, ""])("rejects TURNSTILE_SECRET_KEY %j", (key) => {
    expect(() => parseEnv({ ...required, TURNSTILE_SECRET_KEY: key })).toThrow(
      /TURNSTILE_SECRET_KEY/,
    );
  });

  it("accepts either email transport", () => {
    expect(parseEnv({ ...required, RESEND_API_KEY: "" })).toMatchObject({
      RESEND_API_KEY: undefined,
      SMTP_URL: required.SMTP_URL,
    });
    expect(parseEnv({ ...required, RESEND_API_KEY: "key", SMTP_URL: "" })).toMatchObject({
      RESEND_API_KEY: "key",
      SMTP_URL: undefined,
    });
  });

  it.each([undefined, ""])("rejects a configuration without an email transport (%j)", (value) => {
    expect(() => parseEnv({ ...required, RESEND_API_KEY: value, SMTP_URL: value })).toThrow(
      /RESEND_API_KEY or SMTP_URL/,
    );
  });

  it("rejects an invalid SMTP_URL or EMAIL_FROM", () => {
    expect(() => parseEnv({ ...required, SMTP_URL: "http://localhost" })).toThrow(/SMTP_URL/);
    expect(() => parseEnv({ ...required, EMAIL_FROM: undefined })).toThrow(/EMAIL_FROM/);
  });

  it("names the invalid variable without printing its value", () => {
    expect(() => parseEnv({ ...required, PORT: "secret-looking-value" })).toThrow(/PORT/);
    expect(() => parseEnv({ ...required, PORT: "secret-looking-value" })).not.toThrow(
      /secret-looking-value/,
    );
  });
});
