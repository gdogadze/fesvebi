import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { SchoolRole } from "../../generated/prisma/enums";
import { IS_ALLOWED_WHEN_SUSPENDED } from "../decorators/allow-when-suspended.decorator";
import { PrismaService } from "../prisma.service";
import { findActiveSchool, refuseSuspended } from "./active-school";
import { type GuardedRequest, sessionUser } from "./request-session";

export const RequiredSchoolRoles = Reflector.createDecorator<SchoolRole[]>();

const READING_METHODS = ["GET", "HEAD"];

/** Use it through `@RequireSchoolRole()`. */
@Injectable()
export class SchoolRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  /** The school comes only from the session: nothing in the request can name another one. */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride(RequiredSchoolRoles, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    const { id: userId } = sessionUser(request);
    const active = await findActiveSchool(this.prisma, userId, request.activeOrganizationId, roles);
    if (!active) throw new ForbiddenException();
    const isAllowedWhenSuspended =
      READING_METHODS.includes(request.method) ||
      this.reflector.get<true | undefined>(IS_ALLOWED_WHEN_SUSPENDED, context.getHandler());
    if (!isAllowedWhenSuspended) refuseSuspended(active.school);
    request.school = active.school;
    request.schoolRole = active.role;
    return true;
  }
}
