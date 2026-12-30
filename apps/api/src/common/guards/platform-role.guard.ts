import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { TWO_FACTOR_REQUIRED } from "@fesvebi/shared/auth";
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
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    if (sessionUser(request).platformRole !== required) throw new ForbiddenException();
    if (!request.isTwoFactorVerified) throw new ForbiddenException({ code: TWO_FACTOR_REQUIRED });
    return true;
  }
}
