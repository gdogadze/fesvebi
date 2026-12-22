import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("applies defaults", () => {
    expect(parseEnv({})).toEqual({ PORT: 4000 });
  });

  it("converts numeric values", () => {
    expect(parseEnv({ PORT: "8080" })).toEqual({ PORT: 8080 });
  });

  it("names the invalid variable without printing its value", () => {
    expect(() => parseEnv({ PORT: "secret-looking-value" })).toThrow(/PORT/);
    expect(() => parseEnv({ PORT: "secret-looking-value" })).not.toThrow(/secret-looking-value/);
  });
});
