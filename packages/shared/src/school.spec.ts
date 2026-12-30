import { describe, expect, it } from "vitest";
import { schoolProfileUpdateSchema } from "./school.js";

describe("schoolProfileUpdateSchema", () => {
  it("accepts any part of the profile and removes the spaces around texts", () => {
    expect(schoolProfileUpdateSchema.parse({})).toEqual({});
    expect(
      schoolProfileUpdateSchema.parse({ address: " სატესტო ქუჩა 1 ", description: null }),
    ).toEqual({ address: "სატესტო ქუჩა 1", description: null });
  });

  it("drops the fields that only the operator corrects", () => {
    const verified = { name: "სატესტო სკოლა", registryCode: "000000000", municipalityId: "test-1" };

    expect(schoolProfileUpdateSchema.parse({ slug: "test-school", ...verified })).toEqual({
      slug: "test-school",
    });
  });

  it.each([
    ["slug", "Test School"],
    ["slug", "apply"],
    ["slug", null],
    ["address", "   "],
    ["address", "ა".repeat(201)],
    ["description", "ა".repeat(2001)],
    ["logoFileId", "not-an-id"],
    ["logoFileId", null],
  ])("refuses the %s %j", (field, value) => {
    const result = schoolProfileUpdateSchema.safeParse({ [field]: value });

    expect(result.error?.issues.map(({ path }) => path)).toEqual([[field]]);
  });
});
