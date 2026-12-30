import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { TURNSTILE_FAILED, TURNSTILE_TOKEN_HEADER } from "@fesvebi/shared/turnstile";
import type { Request } from "express";
import type { GuardedRequest } from "../guards/request-session";
import { TurnstileService } from "./turnstile.service";

/** Use it through `@RequireTurnstile()`. */
@Injectable()
export class TurnstileGuard implements CanActivate {
  constructor(private readonly turnstile: TurnstileService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const token = context.switchToHttp().getRequest<Request>().get(TURNSTILE_TOKEN_HEADER);
    if (!token || !(await this.turnstile.verify(token))) {
      throw new ForbiddenException({ code: TURNSTILE_FAILED });
    }
    return true;
  }
}

/** Use it through `@RequireTurnstileFromGuests()`. */
@Injectable()
export class GuestTurnstileGuard extends TurnstileGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.switchToHttp().getRequest<GuardedRequest>().user) return true;
    return super.canActivate(context);
  }
}
