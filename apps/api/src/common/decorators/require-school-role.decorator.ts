import { applyDecorators, createParamDecorator, UseGuards } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { School } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";
import type { GuardedRequest } from "../guards/request-session";
import { RequiredSchoolRoles, SchoolRoleGuard } from "../guards/school-role.guard";

/**
 * Lets only members of the session's active school with one of `roles` through. Others get 403.
 *
 * The method takes the school with `@CurrentSchool()` and passes its ID to the service, which
 * filters every query by it: `where: { id, schoolId }`. A resource of another school is then not
 * found, and the answer is 404, the same as for an ID that does not exist.
 *
 * In a suspended school only reading works. A change is refused with 403 `SCHOOL_SUSPENDED`, unless
 * the method has `@AllowWhenSuspended()`.
 */
export function RequireSchoolRole(...roles: [SchoolRole, ...SchoolRole[]]) {
  return applyDecorators(RequiredSchoolRoles(roles), UseGuards(SchoolRoleGuard));
}

/** Gives a `@RequireSchoolRole` controller method the school it works for. */
export const CurrentSchool = createParamDecorator(
  (_data: unknown, context: ExecutionContext): School => {
    const { school } = context.switchToHttp().getRequest<GuardedRequest>();
    if (!school) throw new Error("@CurrentSchool() needs @RequireSchoolRole()");
    return school;
  },
);

/** Gives a `@RequireSchoolRole` controller method the role of the user in that school. */
export const CurrentSchoolRole = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SchoolRole => {
    const { schoolRole } = context.switchToHttp().getRequest<GuardedRequest>();
    if (!schoolRole) throw new Error("@CurrentSchoolRole() needs @RequireSchoolRole()");
    return schoolRole;
  },
);
