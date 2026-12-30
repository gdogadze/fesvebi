import { describe, expect, it } from "vitest";
import {
  backupCodeSchema,
  newPasswordSchema,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  totpCodeSchema,
} from "./auth.js";

describe("newPasswordSchema", () => {
  it.each([
    [PASSWORD_MIN_LENGTH - 1, false],
    [PASSWORD_MIN_LENGTH, true],
    [PASSWORD_MAX_LENGTH, true],
    [PASSWORD_MAX_LENGTH + 1, false],
  ])("decides by the length alone: %i", (length, isAccepted) => {
    expect(newPasswordSchema.safeParse({ password: "a".repeat(length) }).success).toBe(isAccepted);
  });
});

describe("totpCodeSchema", () => {
  it.each(["012345", "012 345", " 012345\n"])("reads %j as the app shows it", (code) => {
    expect(totpCodeSchema.parse({ code })).toEqual({ code: "012345" });
  });

  it.each(["", "12345", "1234567", "12345a", "aB3dE-5fGh1"])("refuses %j", (code) => {
    expect(totpCodeSchema.safeParse({ code }).success).toBe(false);
  });
});

describe("backupCodeSchema", () => {
  it("keeps the case and drops the spaces around a pasted code", () => {
    expect(backupCodeSchema.parse({ code: " aB3dE-5fGh1 " })).toEqual({ code: "aB3dE-5fGh1" });
  });

  it.each(["", "012345", "aB3dE5fGh1", "aB3dE-5fGh", "aB3dE-5fGh1x"])("refuses %j", (code) => {
    expect(backupCodeSchema.safeParse({ code }).success).toBe(false);
  });
});
