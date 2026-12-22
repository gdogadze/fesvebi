import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const DATABASE_URL = "postgresql://user:password@localhost:5432/db";

describe("parseEnv", () => {
  it("applies defaults", () => {
    expect(parseEnv({ DATABASE_URL })).toEqual({ DATABASE_URL, PORT: 4000 });
  });

  it("converts numeric values", () => {
    expect(parseEnv({ DATABASE_URL, PORT: "8080" })).toMatchObject({ PORT: 8080 });
  });

  it.each([undefined, "", "localhost", "mysql://localhost/db"])(
    "rejects DATABASE_URL %j",
    (url) => {
      expect(() => parseEnv({ DATABASE_URL: url })).toThrow(/DATABASE_URL/);
    },
  );

  it("treats an empty SENTRY_DSN as not set and rejects an invalid one", () => {
    expect(parseEnv({ DATABASE_URL, SENTRY_DSN: "" }).SENTRY_DSN).toBeUndefined();
    expect(() => parseEnv({ DATABASE_URL, SENTRY_DSN: "nope" })).toThrow(/SENTRY_DSN/);
  });

  it("names the invalid variable without printing its value", () => {
    expect(() => parseEnv({ DATABASE_URL, PORT: "secret-looking-value" })).toThrow(/PORT/);
    expect(() => parseEnv({ DATABASE_URL, PORT: "secret-looking-value" })).not.toThrow(
      /secret-looking-value/,
    );
  });
});
