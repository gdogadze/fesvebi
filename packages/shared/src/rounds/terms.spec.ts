import { describe, expect, it } from "vitest";
import { roundDraftSchema, roundTermsSchema, schoolRoundSchema } from "./terms.js";

const TERMS = {
  goalTetri: "50000",
  minScholarshipNetTetri: "50000",
  selectionCriteria: "სატესტო კრიტერიუმი",
  eligibleGroup: "სატესტო ჯგუფი",
  allocationRule: "სატესტო წესი",
  taxNote: "სატესტო წესი",
  refundPolicy: "სატესტო წესი",
  feePolicy: "სატესტო წესი",
  fundraisingStartsAt: "2027-01-15",
  fundraisingEndsAt: "2027-02-15",
  disbursementDeadline: "2027-03-15",
  carryoverDeadline: "2027-04-15",
  recipientId: "test-recipient",
  disburserId: "test-recipient",
};

const wrongFields = (result: { error?: { issues: { path: PropertyKey[] }[] } }) => [
  ...new Set(result.error?.issues.map(({ path }) => path.join("."))),
];

describe("roundTermsSchema", () => {
  it("reads the money as bigint and the days as moments in Tbilisi", () => {
    expect(roundTermsSchema.parse(TERMS)).toEqual({
      ...TERMS,
      goalTetri: 50000n,
      minScholarshipNetTetri: 50000n,
      fundraisingStartsAt: new Date("2027-01-14T20:00:00.000Z"),
      fundraisingEndsAt: new Date("2027-02-15T19:59:59.999Z"),
      disbursementDeadline: new Date("2027-03-15T19:59:59.999Z"),
      carryoverDeadline: new Date("2027-04-15T19:59:59.999Z"),
    });
  });

  it("needs every term except the previous round", () => {
    expect(wrongFields(roundTermsSchema.safeParse({}))).toEqual(Object.keys(TERMS));
    for (const field of Object.keys(TERMS)) {
      expect(wrongFields(roundTermsSchema.safeParse({ ...TERMS, [field]: null }))).toEqual([field]);
    }
    expect(roundTermsSchema.safeParse({ ...TERMS, previousRoundId: null }).success).toBe(true);
  });

  it("has no expiry of a pledge: it is always 14 days", () => {
    expect(roundTermsSchema.parse({ ...TERMS, pledgeExpiryDays: 30 })).not.toHaveProperty(
      "pledgeExpiryDays",
    );
  });
});

describe.each([
  ["roundTermsSchema", roundTermsSchema],
  ["roundDraftSchema", roundDraftSchema],
])("%s", (_name, schema) => {
  it.each([
    ["goalTetri", 50000],
    ["goalTetri", "500.00"],
    ["goalTetri", "0"],
    ["goalTetri", "-50000"],
    ["goalTetri", "9223372036854775808"],
    ["minScholarshipNetTetri", "0"],
    ["minScholarshipNetTetri", "50001"],
    ["selectionCriteria", " "],
    ["selectionCriteria", "ა".repeat(2001)],
    ["eligibleGroup", "ა".repeat(501)],
    ["fundraisingStartsAt", "15.01.2027"],
    ["fundraisingEndsAt", "2027-01-14"],
    ["disbursementDeadline", "2027-02-15"],
    ["carryoverDeadline", "2027-03-01"],
    ["recipientId", ""],
  ])("refuses the %s %j", (field, value) => {
    expect(wrongFields(schema.safeParse({ ...TERMS, [field]: value }))).toEqual([field]);
  });

  it("tells a broken rule between terms from a wrong value", () => {
    const codeOf = (changes: object) =>
      schema.safeParse({ ...TERMS, ...changes }).error?.issues[0]?.code;

    expect(codeOf({ minScholarshipNetTetri: "50001" })).toBe("custom");
    expect(codeOf({ carryoverDeadline: "2027-03-01" })).toBe("custom");
    expect(codeOf({ minScholarshipNetTetri: "0" })).toBe("too_small");
  });
});

describe("roundDraftSchema", () => {
  it("accepts any part of the terms, and null to empty one", () => {
    expect(roundDraftSchema.parse({})).toEqual({});
    expect(roundDraftSchema.parse({ goalTetri: "100", taxNote: null })).toEqual({
      goalTetri: 100n,
      taxNote: null,
    });
    const empty = Object.fromEntries(Object.keys(TERMS).map((field) => [field, null]));
    expect(roundDraftSchema.parse(empty)).toEqual(empty);
  });

  it("keeps only the terms: nobody can send a status or a lock", () => {
    const others = { status: "READY", number: 7, termsLockedAt: null, programId: "other" };

    expect(roundDraftSchema.parse({ goalTetri: "100", ...others })).toEqual({ goalTetri: 100n });
  });

  it("turns back into the same JSON", () => {
    expect(roundDraftSchema.encode(roundDraftSchema.parse(TERMS))).toEqual(TERMS);
  });
});

it("a round always tells which of its terms are empty", () => {
  const round = {
    id: "test-round",
    number: 1,
    status: "DRAFT",
    statusBeforeSuspend: null,
    statusReason: null,
    reviewNote: null,
    ...TERMS,
  };

  expect(schoolRoundSchema.safeParse(round).success).toBe(false);
  expect(schoolRoundSchema.safeParse({ ...round, previousRoundId: null }).success).toBe(true);
});
