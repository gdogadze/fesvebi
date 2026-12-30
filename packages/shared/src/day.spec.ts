import { describe, expect, it } from "vitest";
import { firstDayCodec, lastDayCodec, startOfDay } from "./day.js";

describe("a day in Tbilisi", () => {
  it("starts at midnight there, not in UTC", () => {
    expect(firstDayCodec.decode("2027-01-15")).toEqual(new Date("2027-01-14T20:00:00.000Z"));
  });

  it("is included in a deadline to its last moment", () => {
    expect(lastDayCodec.decode("2027-01-15")).toEqual(new Date("2027-01-15T19:59:59.999Z"));
  });

  it("begins before the UTC day of the same moment", () => {
    const midnight = new Date("2027-01-14T20:00:00.000Z");
    expect(startOfDay(midnight)).toEqual(midnight);
    expect(startOfDay(new Date("2027-01-15T19:59:59.999Z"))).toEqual(midnight);
  });

  it.each(["2027-01-01", "2028-02-29", "2027-07-15", "2027-12-31"])("%s survives JSON", (day) => {
    expect(firstDayCodec.encode(firstDayCodec.decode(day))).toBe(day);
    expect(lastDayCodec.encode(lastDayCodec.decode(day))).toBe(day);
  });

  it.each(["", "15.01.2027", "2027-02-29", "0202-01-15", "2027-01-15T00:00:00Z"])(
    "is not %j",
    (day) => {
      expect(firstDayCodec.safeParse(day).success).toBe(false);
      expect(lastDayCodec.safeParse(day).success).toBe(false);
    },
  );
});
