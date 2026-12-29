import { describe, expect, it } from "vitest";
import { toCallbackPath } from "./callback-path";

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
});
