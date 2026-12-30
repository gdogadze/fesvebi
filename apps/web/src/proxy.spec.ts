import { unstable_doesMiddlewareMatch as doesProxyMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

const ORIGIN = "https://fesvebi.example";

function visit(path: string, cookie?: string) {
  return proxy(new NextRequest(ORIGIN + path, { headers: cookie ? { cookie } : {} }));
}

describe("proxy", () => {
  it.each(["/school", "/school/rounds/1", "/operator/applications", "/donor/donations"])(
    "protects %s",
    (url) => expect(doesProxyMatch({ config, url })).toBe(true),
  );

  it.each([
    "/",
    "/login",
    "/schools",
    "/schools/test-school",
    "/invite/test-token",
    "/api/auth/get-session",
  ])("leaves %s public", (url) => expect(doesProxyMatch({ config, url })).toBe(false));

  it("sends a visitor without a session to the login page and back afterwards", () => {
    const response = visit("/school/rounds?status=DRAFT&page=2");

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") as string);
    expect(location.origin + location.pathname).toBe(`${ORIGIN}/login`);
    expect(location.searchParams.get("callbackURL")).toBe("/school/rounds?status=DRAFT&page=2");
  });

  it.each(["better-auth.session_token", "__Secure-better-auth.session_token"])(
    "lets a visitor with the cookie %s through",
    (name) => {
      expect(visit("/donor/donations", `${name}=value`).headers.get("location")).toBeNull();
    },
  );
});
