import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { PlatformRole } from "../../generated/prisma/enums";
import { type GuardedRequest, sessionUser } from "./request-session";

export const RequiredPlatformRole = Reflector.createDecorator<PlatformRole>();

/** Use it through `@RequirePlatformRole()`. */
@Injectable()
export class PlatformRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride(RequiredPlatformRole, [
      context.getHandler(),
      context.getClass(),
    ]);
    const { platformRole } = sessionUser(context.switchToHttp().getRequest<GuardedRequest>());
    if (platformRole !== required) throw new ForbiddenException();
    return true;
  }
}
