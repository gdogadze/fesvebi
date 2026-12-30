import { APIError } from "better-auth/api";
import { TOO_MANY_PASSWORD_ATTEMPTS } from "@fesvebi/shared/auth";

const MAX_ATTEMPTS = 10;
const WINDOW_MINUTES = 15;

/** No address is longer. Without a limit, long texts would fill the memory. */
const EMAIL_MAX_LENGTH = 254;

const SIGN_IN_PATH = "/sign-in/email";

interface Attempts {
  count: number;
  endsAt: number;
}

/**
 * Pauses password sign-in for an address after too many attempts without the right password.
 * Better Auth's own limit counts by IP address, which we do not let it track. A sign-in link and
 * Google still work meanwhile, so nobody can lock the owner out. Kept in memory because the API is
 * one instance (ADR 0007).
 */
export class PasswordAttempts {
  /** By address. All windows are equally long, so the oldest entries are the first to end. */
  private readonly byEmail = new Map<string, Attempts>();

  /**
   * Counts the attempt before the password is checked, so parallel guesses cannot pass the limit.
   * It counts unknown addresses too: otherwise the answer would tell who has an account.
   */
  count(path: string | undefined, body: unknown): void {
    const email = signInEmail(path, body);
    if (!email) return;
    this.forgetEnded();
    const attempts = this.byEmail.get(email) ?? {
      count: 0,
      endsAt: Date.now() + WINDOW_MINUTES * 60 * 1_000,
    };
    if (attempts.count >= MAX_ATTEMPTS) {
      throw new APIError("TOO_MANY_REQUESTS", { code: TOO_MANY_PASSWORD_ATTEMPTS });
    }
    attempts.count += 1;
    this.byEmail.set(email, attempts);
  }

  /** Starts from zero after the right password. */
  reset(path: string | undefined, body: unknown): void {
    const email = signInEmail(path, body);
    if (email) this.byEmail.delete(email);
  }

  private forgetEnded(): void {
    const now = Date.now();
    for (const [email, { endsAt }] of this.byEmail) {
      if (endsAt > now) return;
      this.byEmail.delete(email);
    }
  }
}

/** The address of a password sign-in, or `undefined` for any other request. */
function signInEmail(path: string | undefined, body: unknown): string | undefined {
  if (path !== SIGN_IN_PATH || typeof body !== "object" || body === null) return undefined;
  if (!("email" in body) || typeof body.email !== "string") return undefined;
  return body.email.length > EMAIL_MAX_LENGTH ? undefined : body.email.toLowerCase();
}
