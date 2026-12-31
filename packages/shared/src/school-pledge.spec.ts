import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmDonationSchema, schoolPledgeQuerySchema } from "./school-pledge.js";

describe("confirmDonationSchema", () => {
  const confirmation = {
    receivedTetri: "5000",
    bankDate: "2027-01-15",
    bankTransactionRef: "TEST-TX-1",
  };

  beforeEach(() => {
    // Already 16 January in Tbilisi.
    vi.useFakeTimers({ now: new Date("2027-01-15T20:00:00.000Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads the bank date as the start of a day in Tbilisi", () => {
    expect(
      confirmDonationSchema.parse({ ...confirmation, bankTransactionRef: " TEST-TX-1 " }),
    ).toEqual({
      receivedTetri: 5000n,
      bankDate: new Date("2027-01-14T20:00:00.000Z"),
      bankTransactionRef: "TEST-TX-1",
    });
  });

  it("takes today in Tbilisi", () => {
    const today = { ...confirmation, bankDate: "2027-01-16" };
    expect(confirmDonationSchema.safeParse(today).success).toBe(true);
  });

  it.each([
    { receivedTetri: "0" },
    { receivedTetri: "-1" },
    { receivedTetri: 5000 },
    { receivedTetri: (2n ** 63n).toString() },
    { bankDate: "2027-01-17" },
    { bankDate: "2027-01-15T10:00:00Z" },
    { bankDate: "" },
    { bankTransactionRef: "" },
    { bankTransactionRef: "  " },
    { bankTransactionRef: "1".repeat(101) },
  ])("refuses %j", (change) => {
    expect(confirmDonationSchema.safeParse({ ...confirmation, ...change }).success).toBe(false);
  });
});

it("cleans the code that the accountant searches for", () => {
  expect(schoolPledgeQuerySchema.parse({ code: " fsv-7k3q " })).toEqual({
    code: "FSV-7K3Q",
    limit: 20,
  });
});
