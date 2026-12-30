import { describe, expect, it } from "vitest";
import { receivedSuggestionSchema, schoolSuggestionSchema } from "./school-suggestion.js";

const SUGGESTION = {
  schoolName: "სატესტო სკოლა",
  municipalityId: "test-1",
  message: "სატესტო მიზეზი",
  suggesterEmail: "guest@example.com",
};

describe("schoolSuggestionSchema", () => {
  it("needs only the name of the school", () => {
    expect(schoolSuggestionSchema.parse({ schoolName: " სატესტო სკოლა " })).toEqual({
      schoolName: "სატესტო სკოლა",
    });
    expect(schoolSuggestionSchema.parse(SUGGESTION)).toEqual(SUGGESTION);
  });

  it.each([
    ["schoolName", undefined],
    ["schoolName", " "],
    ["schoolName", "ა".repeat(201)],
    ["municipalityId", ""],
    ["message", " \n "],
    ["message", "ა".repeat(1001)],
    ["suggesterEmail", ""],
    ["suggesterEmail", "not-an-email"],
    ["suggesterEmail", `${"a".repeat(250)}@example.com`],
  ])("refuses the %s %j", (field, value) => {
    const result = schoolSuggestionSchema.safeParse({ ...SUGGESTION, [field]: value });

    expect(result.error?.issues.map(({ path }) => path)).toEqual([[field]]);
  });
});

it("has no field for an amount, neither when it is sent nor in the list", () => {
  expect(Object.keys(schoolSuggestionSchema.shape)).toEqual(Object.keys(SUGGESTION));
  expect(schoolSuggestionSchema.parse({ ...SUGGESTION, amountTetri: "5000" })).toEqual(SUGGESTION);
  expect(Object.keys(receivedSuggestionSchema.shape)).toEqual([
    "id",
    "schoolName",
    "municipality",
    "message",
    "suggesterEmail",
    "createdAt",
  ]);
});
