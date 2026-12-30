import type { GenericEndpointContext } from "better-auth";
import { APIError } from "better-auth/api";
import type { PrismaClient } from "../../generated/prisma/client";

/** Wrong codes in a row, from the app and backup ones together, before a pause. */
const MAX_ATTEMPTS = 10;
const LOCK_MINUTES = 15;

const VERIFY_PATHS = ["/two-factor/verify-totp", "/two-factor/verify-backup-code"];

/**
 * Better Auth asks for the second factor itself only after a password. A sign-in link or Google
 * gives a full session, so whether it passed 2FA is kept on the session (`twoFactorVerified`) and the
 * platform role guard checks it. These endpoints trust any session, and with one that has not
 * passed 2FA they would give out the secret, new backup codes, or turn 2FA off.
 */
export const DISABLED_TWO_FACTOR_PATHS = [
  "/two-factor/get-totp-uri",
  "/two-factor/generate-backup-codes",
  "/two-factor/disable",
];

/**
 * Better Auth limits wrong codes only during a password sign-in, not in an open session. The
 * attempt is counted before the code is checked, so parallel guesses cannot pass the limit.
 */
export async function limitTwoFactorAttempts(
  prisma: PrismaClient,
  path: string | undefined,
  token: string,
): Promise<void> {
  if (!path || !VERIFY_PATHS.includes(path)) return;
  const own = { user: { sessions: { some: { token } } } };
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + LOCK_MINUTES * 60 * 1_000);

  const [, counted] = await prisma.$transaction([
    prisma.twoFactor.updateMany({
      where: { ...own, lockedUntil: { lte: now } },
      data: { failedVerificationCount: 0, lockedUntil: null },
    }),
    prisma.twoFactor.updateMany({
      where: { ...own, lockedUntil: null },
      data: { failedVerificationCount: { increment: 1 } },
    }),
    prisma.twoFactor.updateMany({
      where: { ...own, lockedUntil: null, failedVerificationCount: { gte: MAX_ATTEMPTS } },
      data: { lockedUntil },
    }),
  ]);
  if (counted.count > 0) return;
  // Without 2FA there is nothing to count, and Better Auth itself answers that it is off.
  if ((await prisma.twoFactor.count({ where: own })) === 0) return;
  throw new APIError("TOO_MANY_REQUESTS", { code: "ACCOUNT_TEMPORARILY_LOCKED" });
}

/**
 * Marks the session after a correct code. Turning 2FA on replaces the session with a new one, and a
 * code after a password opens the first one.
 */
export async function verifySession(
  prisma: PrismaClient,
  { path, context }: GenericEndpointContext,
): Promise<void> {
  const token = (context.newSession ?? context.session)?.session.token;
  if (!path || !VERIFY_PATHS.includes(path) || !token) return;
  await prisma.$transaction([
    prisma.session.updateMany({
      // Backup codes exist before the first code from the app turns 2FA on. They must not
      // verify a session that then stays open while the real operator sets 2FA up.
      where: { token, user: { twoFactorEnabled: true } },
      data: { twoFactorVerified: true },
    }),
    prisma.twoFactor.updateMany({
      where: { user: { sessions: { some: { token } } } },
      data: { failedVerificationCount: 0, lockedUntil: null },
    }),
  ]);
}
