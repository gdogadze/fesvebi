import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { TURNSTILE_TOKEN_HEADER } from "@fesvebi/shared/turnstile";
import type { Request } from "express";
import { TurnstileService } from "./turnstile.service";

/** Use it through `@RequireTurnstile()`. */
@Injectable()
export class TurnstileGuard implements CanActivate {
  constructor(private readonly turnstile: TurnstileService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const token = context.switchToHttp().getRequest<Request>().get(TURNSTILE_TOKEN_HEADER);
    if (!token || !(await this.turnstile.verify(token))) {
      throw new ForbiddenException({ code: "TURNSTILE_FAILED" });
    }
    return true;
  }
}
