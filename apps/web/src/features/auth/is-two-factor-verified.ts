import type { authClient } from "@/lib/auth-client";

type SessionData = typeof authClient.$Infer.Session;

/** The same rule as in the API's session guard: 2FA is on, and this session has passed it. */
export function isTwoFactorVerified({ user, session }: SessionData): boolean {
  return Boolean(user.twoFactorEnabled && session.twoFactorVerified);
}
