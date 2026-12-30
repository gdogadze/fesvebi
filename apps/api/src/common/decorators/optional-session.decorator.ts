import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import type { GuardedRequest } from "../guards/request-session";

export const IS_SESSION_OPTIONAL = "isSessionOptional";

/** Opens an endpoint to everyone, like `@Public()`, but tells it who is signed in, if anyone is. */
export const OptionalSession = () => SetMetadata(IS_SESSION_OPTIONAL, true);

/** Who sends the request. A guest has neither. */
export interface Visitor {
  userId: string | null;
  activeOrganizationId: string | null;
}

/** Gives an `@OptionalSession()` controller method its `Visitor`. */
export const CurrentVisitor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Visitor => {
    const { user, activeOrganizationId } = context.switchToHttp().getRequest<GuardedRequest>();
    return { userId: user?.id ?? null, activeOrganizationId: activeOrganizationId ?? null };
  },
);
