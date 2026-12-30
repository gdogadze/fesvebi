import { describe, expect, it } from "vitest";
import { parseSchoolSearch, searchParamsOf } from "./school-search";

describe("parseSchoolSearch", () => {
  it("reads the search and leaves out everything else", () => {
    const search = { q: "სატესტო", municipalityId: "test-1", cursor: "next" };

    expect(parseSchoolSearch({ ...search, limit: "100", other: "x" })).toEqual(search);
  });

  it("shows the whole list for an address that makes no sense", () => {
    expect(parseSchoolSearch({ q: ["ა", "ბ"] })).toEqual({});
    expect(parseSchoolSearch({ q: "ა".repeat(201) })).toEqual({});
  });
});

it("searchParamsOf leaves out empty values", () => {
  const params = searchParamsOf({ q: "ა & ბ", municipalityId: "", cursor: undefined });

  expect([...params]).toEqual([["q", "ა & ბ"]]);
});
