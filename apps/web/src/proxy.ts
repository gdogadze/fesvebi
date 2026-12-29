import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Sends a visitor without a session cookie to the login page. The cookie is not verified here:
 * the API checks the session and the role on every request.
 */
export function proxy(request: NextRequest): NextResponse {
  if (getSessionCookie(request)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  const login = new URL("/login", request.url);
  login.searchParams.set("callbackURL", pathname + search);
  return NextResponse.redirect(login);
}

export const config = { matcher: ["/school/:path*", "/operator/:path*", "/donor/:path*"] };
