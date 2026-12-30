import type { Request } from "express";
import type { School, User } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";

/** The signed-in user. Without the email, so that it does not travel with every request. */
export type SessionUser = Pick<User, "id" | "platformRole">;

/** What the guards put on the request for the decorators and for each other. */
export interface GuardedRequest extends Request {
  /** Set by `SessionGuard`, on every endpoint that is not `@Public()`. */
  user?: SessionUser;
  activeOrganizationId?: string | null;
  /** The user has 2FA on and has passed it in this session. */
  isTwoFactorVerified?: boolean;
  /** Set by `SchoolRoleGuard`. */
  school?: School;
  schoolRole?: SchoolRole;
}

/** A missing user is a mistake in the code: the session guard has already refused strangers. */
export function sessionUser({ user }: GuardedRequest): SessionUser {
  if (!user) throw new Error("A @Public() endpoint has no signed-in user");
  return user;
}
