import { describe, expect, it } from "vitest";
import { redact } from "./redact";

const EMAIL_HASH = /^email:[0-9a-f]{16}$/;

describe("redact", () => {
  it.each(["iban", "authorization", "cookie", "set-cookie", "publicName", "statusToken"])(
    "hides %s at any depth",
    (key) => {
      expect(redact({ a: [{ [key]: "value" }] })).toEqual({ a: [{ [key]: "[REDACTED]" }] });
    },
  );

  it.each(["email", "donorEmail", "EMAIL"])("hashes %s", (key) => {
    expect(redact({ [key]: "donor@example.com" })).toEqual({
      [key]: expect.stringMatching(EMAIL_HASH) as string,
    });
  });

  it("gives the same hash for the same address in any letter case", () => {
    expect(redact("Donor@Example.com")).toBe(redact("donor@example.com"));
  });

  it("removes emails and IBANs from free text", () => {
    const text =
      "sent to donor@example.com from GE29NB0000000101904917 / GE29 NB00 0000 0101 9049 17";
    const result = redact(text);
    expect(result).not.toContain("donor@example.com");
    expect(result).not.toMatch(/0101/);
    expect(result).toMatch(/^sent to email:[0-9a-f]{16} from \[REDACTED\] \/ \[REDACTED\]$/);
  });

  it("keeps everything else", () => {
    const value = { status: 200, ok: true, nothing: null, path: "/api/v1/schools" };
    expect(redact(value)).toEqual(value);
  });
});
