import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * The secret in the link of a guest. The database holds only its hash, yet a repeated request has
 * to get the same link again, so the token is computed from the key of the request. Without the
 * secret of the server nobody can compute it.
 */
export function statusTokenOf(idempotencyKey: string, secret: string): string {
  // A key of its own, so that nothing else signed with the same secret passes for this token.
  const key = createHmac("sha256", secret).update("pledge-status").digest();
  return createHmac("sha256", key).update(idempotencyKey).digest("base64url");
}

export function hashStatusToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Takes the same time wherever the hashes differ. They always have the same length. */
export function isStatusToken(token: string, storedHash: string): boolean {
  return timingSafeEqual(Buffer.from(hashStatusToken(token)), Buffer.from(storedHash));
}
