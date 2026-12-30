import { describe, expect, it } from "vitest";
import { schoolSearchQuerySchema } from "./school-search.js";

describe("schoolSearchQuerySchema", () => {
  it("accepts an empty search, also from a form that sends its empty fields", () => {
    expect(schoolSearchQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(schoolSearchQuerySchema.parse({ q: "  ", municipalityId: "" })).toEqual({
      q: "",
      municipalityId: "",
      limit: 20,
    });
  });

  it("removes the spaces around the name", () => {
    expect(schoolSearchQuerySchema.parse({ q: " სატესტო " }).q).toBe("სატესტო");
  });

  it.each([
    ["q", "ა".repeat(201)],
    ["q", ["ა", "ბ"]],
    ["municipalityId", ["test-1", "test-2"]],
    ["cursor", ""],
    ["limit", "101"],
  ])("refuses the %s %j", (field, value) => {
    const result = schoolSearchQuerySchema.safeParse({ [field]: value });

    expect(result.error?.issues.map(({ path }) => path)).toEqual([[field]]);
  });
});
