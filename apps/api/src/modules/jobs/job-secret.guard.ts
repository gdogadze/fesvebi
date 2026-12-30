import { createHash, timingSafeEqual } from "node:crypto";
import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";

/** Lets in only the scheduled workflow, which knows `JOB_SECRET`. */
@Injectable()
export class JobSecretGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(context: ExecutionContext): boolean {
    const received = context.switchToHttp().getRequest<Request>().get("X-Job-Secret") ?? "";
    // The hashes have the same length, which the comparison needs and which hides the real one.
    if (!timingSafeEqual(sha256(received), sha256(this.env.JOB_SECRET))) {
      throw new UnauthorizedException();
    }
    return true;
  }
}

function sha256(text: string): Buffer {
  return createHash("sha256").update(text).digest();
}
