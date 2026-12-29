import { isIP } from "node:net";
import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";

/** `<entity>.<action>`, for example `round.transition`. */
export type AuditAction = `${string}.${string}`;

/** Who did what, and from where. */
export interface AuditContext {
  /** `null` when the system acts, not a user. */
  actorId: string | null;
  action: AuditAction;
  ip?: string;
}

/**
 * Names the action that a controller method performs: `@Audited("round.transition")`.
 *
 * It only names it. The method takes the context with `@CurrentAuditContext()` and passes it to
 * its service, which calls `AuditService.record(tx, …)` inside its own transaction. Only the
 * service knows the transaction and the state before and after, and passing both explicitly is
 * simpler than keeping the transaction in AsyncLocalStorage.
 */
export const Audited = Reflector.createDecorator<AuditAction>();

const reflector = new Reflector();

/** `isIP` accepts any text after the `%` of an IPv6 zone ID, and the caller can choose that text. */
function isPlainIp(value: string): boolean {
  return isIP(value) !== 0 && !value.includes("%");
}

/** Gives an `@Audited` controller method its `AuditContext`. */
export const CurrentAuditContext = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuditContext => {
    const action = reflector.get(Audited, context.getHandler());
    if (!action) throw new Error("@CurrentAuditContext() needs @Audited() on the same method");
    // The auth guard sets `user` from the session.
    const { user, ip } = context.switchToHttp().getRequest<Request & { user?: { id: string } }>();
    if (!user) throw new Error(`"${action}" is audited, so it needs a signed-in user`);
    return { actorId: user.id, action, ip: ip && isPlainIp(ip) ? ip : undefined };
  },
);
