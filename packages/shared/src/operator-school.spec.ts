import { describe, expect, it } from "vitest";
import { operatorInvitationSchema, operatorSchoolUpdateSchema } from "./operator-school.js";

describe("operatorSchoolUpdateSchema", () => {
  it("accepts any part of the verified data and removes the spaces around it", () => {
    expect(operatorSchoolUpdateSchema.parse({})).toEqual({});
    expect(operatorSchoolUpdateSchema.parse({ name: " სატესტო სკოლა " })).toEqual({
      name: "სატესტო სკოლა",
    });
  });

  it("drops everything else", () => {
    const others = { slug: "test-school", status: "SUSPENDED", address: "სატესტო ქუჩა 1" };

    expect(operatorSchoolUpdateSchema.parse({ registryCode: "000000000", ...others })).toEqual({
      registryCode: "000000000",
    });
  });

  it.each([
    ["name", " "],
    ["name", "ა".repeat(201)],
    ["registryCode", "12345678"],
    ["municipalityId", ""],
    ["municipalityId", null],
  ])("refuses the %s %j", (field, value) => {
    const result = operatorSchoolUpdateSchema.safeParse({ [field]: value });

    expect(result.error?.issues.map(({ path }) => path)).toEqual([[field]]);
  });
});

describe("operatorInvitationSchema", () => {
  it("drops a role: the operator cannot choose one", () => {
    const email = "admin@example.com";

    expect(operatorInvitationSchema.parse({ email, role: "SCHOOL_ACCOUNTANT" })).toEqual({ email });
  });

  it("refuses a wrong address", () => {
    expect(operatorInvitationSchema.safeParse({ email: "wrong" }).success).toBe(false);
  });
});
