import { describe, expect, it } from "vitest";
import { lastDayCodec } from "./day.js";
import {
  createPledgeSchema,
  generateReferenceCode,
  referenceCodeSchema,
  transferBlockOf,
  transferDeadline,
  transferInstructionsOf,
} from "./pledge.js";

describe("reference codes", () => {
  it("use the whole alphabet and are valid", () => {
    // Four different characters each time, one after the other.
    let next = 0;
    const codes = Array.from({ length: 30 }, () =>
      generateReferenceCode((max) => {
        expect(max).toBe(30);
        return next++ % max;
      }),
    );

    expect(codes[0]).toBe("FSV-2345");
    for (const code of codes) expect(referenceCodeSchema.safeParse(code).success).toBe(true);
    expect(new Set(codes.join("").replaceAll("FSV-", "")).size).toBe(30);
  });

  it.each([
    "FSV-7K3",
    "FSV-7K3QA",
    "7K3Q",
    "fsv-7k3q",
    "FSV-7K3O",
    "FSV-7K30",
    "FSV-7K3I",
    "FSV-7K31",
  ])("refuse %s", (code) => {
    expect(referenceCodeSchema.safeParse(code).success).toBe(false);
  });
});

describe("createPledgeSchema", () => {
  const pledge = { amountTetri: "5000", donorEmail: "donor@example.com" };

  it("cleans the email and takes an amount without a minimum", () => {
    const parsed = createPledgeSchema.parse({
      amountTetri: "1",
      donorEmail: "  Donor@Example.COM ",
      publicName: " TEST-NAME ",
    });
    expect(parsed).toEqual({
      amountTetri: 1n,
      donorEmail: "donor@example.com",
      publicName: "TEST-NAME",
    });
  });

  it.each([undefined, null, "", "   "])(
    "makes a donor with the name %j anonymous",
    (publicName) => {
      expect(createPledgeSchema.parse({ ...pledge, publicName }).publicName).toBeNull();
    },
  );

  it.each([
    { amountTetri: "0" },
    { amountTetri: "-1" },
    { amountTetri: "10.5" },
    { amountTetri: 5000 },
    { amountTetri: (2n ** 63n).toString() },
    { donorEmail: "" },
    { donorEmail: "not-an-email" },
    { donorEmail: `${"a".repeat(250)}@example.com` },
    { publicName: "a".repeat(101) },
  ])("refuses %j", (change) => {
    expect(createPledgeSchema.safeParse({ ...pledge, ...change }).success).toBe(false);
  });
});

it("puts the code into the purpose and leaves out the rest of the bank details", () => {
  const recipient = {
    id: "test-recipient",
    accountHolder: "TEST-HOLDER",
    iban: "TEST-IBAN",
    bankName: "TEST-BANK",
    treasuryCode: null,
    paymentPurposeTemplate: "{code} donation {code}",
  };
  expect(transferInstructionsOf(recipient, "FSV-7K3Q")).toEqual({
    accountHolder: "TEST-HOLDER",
    iban: "TEST-IBAN",
    bankName: "TEST-BANK",
    treasuryCode: null,
    purpose: "FSV-7K3Q donation FSV-7K3Q",
  });
});

it("ends the transfer with the pledge or with the fundraising, whichever is first", () => {
  const [early, late] = [new Date("2027-01-15"), new Date("2027-01-20")];
  expect(transferDeadline(early, late)).toBe(early);
  expect(transferDeadline(late, early)).toBe(early);
});

describe("transferBlockOf", () => {
  const NOW = new Date("2027-01-20T12:00:00.000Z");
  const round = {
    status: "FUNDRAISING" as const,
    fundraisingEndsAt: lastDayCodec.decode("2027-02-15"),
    recipient: { verifiedAt: NOW },
    program: { school: { status: "ACTIVE" as const } },
  };
  const expiresAt = new Date("2027-02-03T12:00:00.000Z");
  const suspendedSchool = { program: { school: { status: "SUSPENDED" as const } } };

  it.each([
    [null, {}],
    [null, { status: "DISBURSING" as const }],
    ["ROUND_SUSPENDED", { status: "SUSPENDED" as const, ...suspendedSchool }],
    ["ROUND_CANCELLED", { status: "CANCELLED" as const, recipient: null }],
    ["SCHOOL_SUSPENDED", { ...suspendedSchool, recipient: { verifiedAt: null } }],
    ["RECIPIENT_NOT_VERIFIED", { recipient: { verifiedAt: null } }],
    ["RECIPIENT_NOT_VERIFIED", { recipient: null }],
  ])("is %s for a round with %j", (block, change) => {
    expect(transferBlockOf({ expiresAt, round: { ...round, ...change } }, NOW)).toBe(block);
  });

  it.each([
    ["the pledge", "2027-02-15"],
    ["the fundraising", "2027-02-03"],
  ])("ends with the last day of %s, in Tbilisi", (_what, endsOn) => {
    const pledge = {
      expiresAt: endsOn === "2027-02-03" ? new Date("2027-02-20T12:00:00.000Z") : expiresAt,
      round: {
        ...round,
        status: "CANCELLED" as const,
        fundraisingEndsAt: lastDayCodec.decode(endsOn),
      },
    };

    expect(transferBlockOf(pledge, new Date("2027-02-03T19:59:59.999Z"))).toBe("ROUND_CANCELLED");
    expect(transferBlockOf(pledge, new Date("2027-02-03T20:00:00.000Z"))).toBe("DEADLINE_PASSED");
  });
});
