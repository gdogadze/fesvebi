import { describe, expect, it } from "vitest";
import { OPERATOR_PATH, splitCallbackError, toCallbackPath } from "./callback-path";

describe("toCallbackPath", () => {
  it.each(["/donor/donations", "/school/rounds?status=DRAFT#top"])("keeps %s", (path) => {
    expect(toCallbackPath(path)).toBe(path);
  });

  it.each([
    undefined,
    "",
    "donor",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
    ["/donor", "/school"],
  ])("replaces %j with the login page", (value) => {
    expect(toCallbackPath(value)).toBe("/login");
  });

  it("can have another default", () => {
    expect(toCallbackPath("//evil.example", OPERATOR_PATH)).toBe(OPERATOR_PATH);
    expect(toCallbackPath("/operator/schools", OPERATOR_PATH)).toBe("/operator/schools");
  });
});

describe("splitCallbackError", () => {
  it.each([
    ["/donor", { path: "/donor" }],
    ["/donor?error=TOKEN_EXPIRED", { path: "/donor", error: "TOKEN_EXPIRED" }],
    ["/donor?a=1&error=INVALID_TOKEN#top", { path: "/donor?a=1#top", error: "INVALID_TOKEN" }],
  ])("reads %s", (callbackPath, parts) => {
    expect(splitCallbackError(callbackPath)).toEqual(parts);
  });
});
