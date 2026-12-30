import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { SchoolRole } from "../../generated/prisma/enums";
import { PrismaService } from "../prisma.service";
import { type GuardedRequest, sessionUser } from "./request-session";

export const RequiredSchoolRoles = Reflector.createDecorator<SchoolRole[]>();

/** Use it through `@RequireSchoolRole()`. */
@Injectable()
export class SchoolRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * The membership is read on every request, so a removed member loses access at once. The school
   * comes only from the session: nothing in the request can name another one.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride(RequiredSchoolRoles, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    const { id: userId } = sessionUser(request);
    const { activeOrganizationId } = request;
    if (!activeOrganizationId) throw new ForbiddenException();

    const school = await this.prisma.school.findFirst({
      where: {
        organizationId: activeOrganizationId,
        organization: { members: { some: { userId, role: { in: roles } } } },
      },
    });
    if (!school) throw new ForbiddenException();
    request.school = school;
    return true;
  }
}
