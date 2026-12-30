import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { fromNodeHeaders } from "better-auth/node";
import type { Response } from "express";
import { IS_PUBLIC } from "../../common/decorators/public.decorator";
import type { GuardedRequest } from "../../common/guards/request-session";
import { AuthService } from "./auth.service";

/** Runs before every endpoint and refuses requests without a session, unless it is `@Public()`. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride(IS_PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const http = context.switchToHttp();
    const request = http.getRequest<GuardedRequest>();
    const { headers, response: current } = await this.auth.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      returnHeaders: true,
    });
    // A visit extends the session, and the browser has to keep its cookie for as long.
    http.getResponse<Response>().append("Set-Cookie", headers.getSetCookie());
    if (!current) throw new UnauthorizedException();

    const { user, session } = current;
    request.user = { id: user.id, platformRole: user.platformRole ?? null };
    request.activeOrganizationId = session.activeOrganizationId;
    request.isTwoFactorVerified = Boolean(user.twoFactorEnabled && session.twoFactorVerified);
    return true;
  }
}
