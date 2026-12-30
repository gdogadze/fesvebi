import { describe, expect, it } from "vitest";
import { recipientEntitySchema, recipientEntityUpdateSchema } from "./recipient.js";

const DETAILS = {
  type: "SCHOOL",
  legalName: "სატესტო სკოლა",
  identificationCode: "000000000",
  accountHolder: "სატესტო სკოლა",
  iban: "GE57XX0000000000001234",
  bankName: "სატესტო ბანკი",
  paymentPurposeTemplate: "შემოწირულობა {code}",
};

describe("recipientEntitySchema", () => {
  it("accepts a school or a partner, with or without a treasury code", () => {
    for (const type of ["SCHOOL", "PARTNER"]) {
      expect(recipientEntitySchema.parse({ ...DETAILS, type })).toEqual({ ...DETAILS, type });
    }
    expect(recipientEntitySchema.parse({ ...DETAILS, treasuryCode: " 000000000 " })).toEqual({
      ...DETAILS,
      treasuryCode: "000000000",
    });
  });

  it.each([
    ["type", "DONOR"],
    ["legalName", " "],
    ["identificationCode", "12345678"],
    // The length of a personal number.
    ["identificationCode", "00000000000"],
    ["accountHolder", ""],
    ["iban", "GE00XX0000000000001234"],
    ["bankName", "ა".repeat(101)],
    ["treasuryCode", "კოდი"],
    ["paymentPurposeTemplate", "შემოწირულობა"],
    ["paymentPurposeTemplate", `{code}${"ა".repeat(140)}`],
  ])("refuses the %s %j", (field, value) => {
    const result = recipientEntitySchema.safeParse({ ...DETAILS, [field]: value });

    expect(new Set(result.error?.issues.map(({ path }) => path.join(".")))).toEqual(
      new Set([field]),
    );
  });
});

describe("recipientEntityUpdateSchema", () => {
  it("keeps only the sent details: nobody can send a verification", () => {
    const changes = { bankName: "სხვა ბანკი", treasuryCode: null };
    const others = { verifiedAt: "2027-01-01T00:00:00.000Z", revision: 5, schoolId: "other" };

    expect(recipientEntityUpdateSchema.parse({ ...changes, ...others })).toEqual(changes);
  });
});
