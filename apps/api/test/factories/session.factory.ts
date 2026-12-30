import type { Prisma, Session } from "../../src/generated/prisma/client";

const SESSION_MS = 30 * 24 * 60 * 60 * 1_000;

let sequence = 0;

/** Creates a session as signing in does. `sessionCookie()` turns it into a request header. */
export function createSession(
  prisma: Prisma.TransactionClient,
  data: Pick<Session, "userId"> & Partial<Session>,
): Promise<Session> {
  sequence += 1;
  const now = new Date();
  return prisma.session.create({
    data: {
      id: `test-session-${sequence}`,
      token: `test-session-token-${sequence}`,
      expiresAt: new Date(now.getTime() + SESSION_MS),
      createdAt: now,
      updatedAt: now,
      ...data,
    },
  });
}
