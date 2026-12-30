import { applyDecorators, UseGuards } from "@nestjs/common";
import type { PlatformRole } from "../../generated/prisma/enums";
import { PlatformRoleGuard, RequiredPlatformRole } from "../guards/platform-role.guard";

/**
 * Lets only users with this platform role through, and only after 2FA in the current session.
 * Without the role the answer is 403 `FORBIDDEN`, without 2FA it is 403 `TWO_FACTOR_REQUIRED`.
 */
export function RequirePlatformRole(role: PlatformRole) {
  return applyDecorators(RequiredPlatformRole(role), UseGuards(PlatformRoleGuard));
}
