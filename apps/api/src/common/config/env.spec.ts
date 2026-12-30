import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const required = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/db",
  BETTER_AUTH_SECRET: "test-only-secret-of-32-characters",
  BETTER_AUTH_URL: "http://localhost:3000",
  S3_ENDPOINT: "http://localhost:9000",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY: "test-access-key",
  S3_SECRET_KEY: "test-s3-secret",
  S3_BUCKET_PUBLIC: "public",
  S3_BUCKET_PRIVATE: "private",
  PUBLIC_FILES_BASE_URL: "http://localhost:9000/public",
  SMTP_URL: "smtp://localhost:1025",
  EMAIL_FROM: "noreply@example.com",
  TURNSTILE_SECRET_KEY: "test-secret-key",
  WEB_REVALIDATE_URL: "http://localhost:3000/api/revalidate",
  WEB_REVALIDATE_SECRET: "test-revalidate-secret-of-32-or-more",
  JOB_SECRET: "test-job-secret-of-32-or-more-characters",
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

  it.each([undefined, "", "localhost"])("rejects WEB_REVALIDATE_URL %j", (url) => {
    expect(() => parseEnv({ ...required, WEB_REVALIDATE_URL: url })).toThrow(/WEB_REVALIDATE_URL/);
  });

  it.each([undefined, "", "shorter-than-32-characters"])(
    "rejects WEB_REVALIDATE_SECRET %j",
    (secret) => {
      expect(() => parseEnv({ ...required, WEB_REVALIDATE_SECRET: secret })).toThrow(
        /WEB_REVALIDATE_SECRET/,
      );
    },
  );

  it.each([undefined, "", "shorter-than-32-characters"])("rejects JOB_SECRET %j", (secret) => {
    expect(() => parseEnv({ ...required, JOB_SECRET: secret })).toThrow(/JOB_SECRET/);
  });

  it.each([undefined, "", "shorter-than-32-characters"])("rejects BETTER_AUTH_SECRET %j", (key) => {
    expect(() => parseEnv({ ...required, BETTER_AUTH_SECRET: key })).toThrow(/BETTER_AUTH_SECRET/);
  });

  it.each([
    undefined,
    "",
    "localhost:3000",
    "https://fesvebi.example/",
    "https://x.example/api/auth",
  ])("rejects BETTER_AUTH_URL %j", (url) => {
    expect(() => parseEnv({ ...required, BETTER_AUTH_URL: url })).toThrow(/BETTER_AUTH_URL/);
  });

  it("accepts the Google credentials only as a pair", () => {
    const google = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" };
    expect(parseEnv({ ...required, ...google })).toMatchObject(google);
    expect(
      parseEnv({ ...required, GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" }).GOOGLE_CLIENT_ID,
    ).toBeUndefined();
    expect(() => parseEnv({ ...required, GOOGLE_CLIENT_ID: "id" })).toThrow(/GOOGLE_CLIENT_SECRET/);
    expect(() => parseEnv({ ...required, GOOGLE_CLIENT_SECRET: "secret" })).toThrow(
      /GOOGLE_CLIENT_ID/,
    );
  });

  it.each([
    "S3_ENDPOINT",
    "S3_REGION",
    "S3_ACCESS_KEY",
    "S3_SECRET_KEY",
    "S3_BUCKET_PUBLIC",
    "S3_BUCKET_PRIVATE",
    "PUBLIC_FILES_BASE_URL",
  ])("rejects a configuration without %s", (name) => {
    expect(() => parseEnv({ ...required, [name]: "" })).toThrow(name);
  });

  it("accepts PUBLIC_FILES_BASE_URL with and without a slash at the end", () => {
    const { PUBLIC_FILES_BASE_URL } = parseEnv({
      ...required,
      PUBLIC_FILES_BASE_URL: "https://files.example/public/",
    });
    expect(PUBLIC_FILES_BASE_URL).toBe("https://files.example/public");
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
