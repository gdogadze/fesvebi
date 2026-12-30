import { describe, expect, it } from "vitest";
import { programSchema, programUpdateSchema } from "./program.js";

const PROGRAM = { slug: "test-program", title: "სატესტო პროგრამა", description: "სატესტო აღწერა" };

describe("programSchema", () => {
  it("accepts a program and trims its texts", () => {
    expect(programSchema.parse({ ...PROGRAM, title: " სატესტო პროგრამა " })).toEqual(PROGRAM);
  });

  it.each([
    ["slug", "Test Program"],
    ["title", " "],
    ["title", "ა".repeat(201)],
    ["description", ""],
    ["description", "ა".repeat(2001)],
  ])("refuses the %s %j", (field, value) => {
    const result = programSchema.safeParse({ ...PROGRAM, [field]: value });

    expect(result.error?.issues.map(({ path }) => path.join("."))).toEqual([field]);
  });
});

it("changes only the sent fields of a program", () => {
  expect(programUpdateSchema.parse({ title: "სხვა", schoolId: "other" })).toEqual({
    title: "სხვა",
  });
});
