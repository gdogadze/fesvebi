import { describe, expect, it } from "vitest";
import {
  applicationListQuerySchema,
  rejectApplicationSchema,
  schoolApplicationSchema,
} from "./school-application.js";

const application = {
  schoolName: "სატესტო სკოლა",
  registryCode: "000000000",
  municipalityId: "test-municipality",
  contactName: "სატესტო კონტაქტი",
  contactEmail: "contact@example.com",
  authorizationLetterFileId: "3f0e8a52-7c1b-4d6e-9a2f-5b8c7d6e4f10",
};

describe("schoolApplicationSchema", () => {
  it("accepts an application without a phone number", () => {
    expect(schoolApplicationSchema.parse(application)).toEqual(application);
  });

  it("drops the spaces around typed text", () => {
    const typed = {
      ...application,
      schoolName: " სატესტო სკოლა ",
      registryCode: " 000000000 ",
      contactName: " სატესტო კონტაქტი ",
      contactPhone: " +995 000 00 00 00 ",
    };

    expect(schoolApplicationSchema.parse(typed)).toEqual({
      ...application,
      contactPhone: "+995 000 00 00 00",
    });
  });

  it.each([
    ["schoolName", " "],
    ["schoolName", "ა".repeat(201)],
    ["registryCode", "12345"],
    ["registryCode", "0000000000"],
    ["registryCode", "00000000a"],
    ["municipalityId", ""],
    ["contactName", " "],
    ["contactEmail", "not-an-email"],
    ["contactPhone", ""],
    ["contactPhone", "12345"],
    ["contactPhone", "call me maybe"],
    ["authorizationLetterFileId", ""],
    ["authorizationLetterFileId", "../secret"],
  ])("refuses the %s %j", (field, value) => {
    const result = schoolApplicationSchema.safeParse({ ...application, [field]: value });

    expect(result.error?.issues.map(({ path }) => path)).toEqual([[field]]);
  });
});

describe("applicationListQuerySchema", () => {
  it("reads the text of a query string and has a default page size", () => {
    expect(applicationListQuerySchema.parse({ status: "APPROVED", limit: "5" })).toEqual({
      status: "APPROVED",
      limit: 5,
    });
    expect(applicationListQuerySchema.parse({})).toEqual({ limit: 20 });
  });

  it.each([{ status: "OTHER" }, { limit: "0" }, { limit: "101" }, { limit: "x" }, { cursor: "" }])(
    "refuses %j",
    (query) => {
      expect(applicationListQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});

describe("rejectApplicationSchema", () => {
  it.each(["", " \n ", "ა".repeat(1001)])("refuses the note %j", (reviewNote) => {
    expect(rejectApplicationSchema.safeParse({ reviewNote }).success).toBe(false);
  });
});
