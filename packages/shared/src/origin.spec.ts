import { describe, expect, it } from "vitest";
import { originSchema } from "./origin.js";

describe("originSchema", () => {
  it.each(["http://localhost:4000", "https://fesvebi.example"])("accepts %s", (url) => {
    expect(originSchema.parse(url)).toBe(url);
  });

  it.each([
    "",
    "localhost",
    "ftp://localhost",
    "http://localhost:4000/",
    "http://localhost:4000/api",
    "https://fesvebi.example?a=1",
    "https://fesvebi.example#a",
    "https://user:password@fesvebi.example",
  ])("rejects %j", (url) => {
    expect(originSchema.safeParse(url).success).toBe(false);
  });
});
