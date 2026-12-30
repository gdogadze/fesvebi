import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  API_INTERNAL_URL: "http://localhost:4000",
  NEXT_PUBLIC_SITE_URL: "https://fesvebi.example",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "test-site-key",
  REVALIDATE_SECRET: "test-revalidate-secret-of-32-or-more",
};

describe("parseEnv", () => {
  it("accepts origins", () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  it("treats an empty NEXT_PUBLIC_SENTRY_DSN as not set and rejects an invalid one", () => {
    expect(parseEnv({ ...valid, NEXT_PUBLIC_SENTRY_DSN: "" })).toEqual(valid);
    expect(() => parseEnv({ ...valid, NEXT_PUBLIC_SENTRY_DSN: "nope" })).toThrow(/SENTRY_DSN/);
  });

  it.each([undefined, ""])("rejects NEXT_PUBLIC_TURNSTILE_SITE_KEY %j", (key) => {
    expect(() => parseEnv({ ...valid, NEXT_PUBLIC_TURNSTILE_SITE_KEY: key })).toThrow(
      /NEXT_PUBLIC_TURNSTILE_SITE_KEY/,
    );
  });

  it.each([undefined, "", "shorter-than-32-characters"])(
    "rejects REVALIDATE_SECRET %j",
    (secret) => {
      expect(() => parseEnv({ ...valid, REVALIDATE_SECRET: secret })).toThrow(/REVALIDATE_SECRET/);
    },
  );

  it.each([
    ["missing", undefined],
    ["not a URL", "localhost"],
    ["another protocol", "ftp://localhost"],
    ["with a trailing slash", "http://localhost:4000/"],
    ["with a path", "http://localhost:4000/api"],
  ])("rejects API_INTERNAL_URL %s", (_name, value) => {
    expect(() => parseEnv({ ...valid, API_INTERNAL_URL: value })).toThrow(/API_INTERNAL_URL/);
  });
});
