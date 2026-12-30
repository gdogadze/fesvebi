import type { Env } from "../../common/config/env";
import type { PrismaClient } from "../../generated/prisma/client";

/**
 * Better Auth has these on once passwords are, and nothing here uses them: a password changes only
 * through a link to the mailbox, and signing in sends a new confirmation link.
 */
export const DISABLED_PASSWORD_PATHS = [
  "/change-password",
  "/verify-password",
  "/send-verification-email",
];

/**
 * The page for a new password. Better Auth's own link has the token in its path, where our logs
 * would keep it. Its `callbackURL` is where the user goes after signing in; the web checks it.
 */
export function resetPasswordLink({ BETTER_AUTH_URL }: Env, url: string, token: string): string {
  const link = new URL("/reset-password", BETTER_AUTH_URL);
  link.searchParams.set("token", token);
  const callbackURL = new URL(url).searchParams.get("callbackURL");
  if (callbackURL) link.searchParams.set("callbackURL", callbackURL);
  return link.toString();
}

/**
 * Whoever set a password through the link owns the mailbox, so the address is confirmed too. Like
 * after a sign-in link, nothing that was attached before this proof may stay: somebody else could
 * have registered the address.
 */
export async function confirmEmailAfterReset(
  prisma: PrismaClient,
  { id, emailVerified }: { id: string; emailVerified: boolean },
): Promise<void> {
  if (emailVerified) return;
  await prisma.$transaction([
    prisma.account.deleteMany({ where: { userId: id, providerId: { not: "credential" } } }),
    prisma.user.update({ where: { id }, data: { emailVerified: true } }),
  ]);
}
