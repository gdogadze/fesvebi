import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import { type GuardedRequest, sessionUser, type SessionUser } from "../guards/request-session";

/** Gives a controller method the signed-in user. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionUser =>
    sessionUser(context.switchToHttp().getRequest<GuardedRequest>()),
);
