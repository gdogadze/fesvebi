import { applyDecorators, UseGuards } from "@nestjs/common";
import type { PlatformRole } from "../../generated/prisma/enums";
import { PlatformRoleGuard, RequiredPlatformRole } from "../guards/platform-role.guard";

/** Lets only users with this platform role through. Others get 403. */
export function RequirePlatformRole(role: PlatformRole) {
  return applyDecorators(RequiredPlatformRole(role), UseGuards(PlatformRoleGuard));
}
