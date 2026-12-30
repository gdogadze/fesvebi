import { SetMetadata } from "@nestjs/common";

export const IS_ALLOWED_WHEN_SUSPENDED = "isAllowedWhenSuspended";

/**
 * Lets the members of a suspended school use an endpoint that changes something. Only for what
 * finishes financial work that has already begun (design doc §9.11). It works on a single method,
 * so that no controller can open all of its endpoints at once.
 */
export const AllowWhenSuspended = (): MethodDecorator =>
  SetMetadata(IS_ALLOWED_WHEN_SUSPENDED, true);
