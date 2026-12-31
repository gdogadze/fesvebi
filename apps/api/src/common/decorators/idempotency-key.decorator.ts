import { IDEMPOTENCY_KEY_HEADER, IDEMPOTENCY_KEY_REQUIRED } from "@fesvebi/shared/idempotency";
import { BadRequestException, createParamDecorator, type ExecutionContext } from "@nestjs/common";
import { ApiHeader } from "@nestjs/swagger";
import type { Request } from "express";
import { ZodValidationException } from "nestjs-zod";
import { z } from "zod";

const headersSchema = z.object({ [IDEMPOTENCY_KEY_HEADER]: z.uuid() });

const documentHeader: ParameterDecorator = (target, method) => {
  const descriptor = method && Object.getOwnPropertyDescriptor(target, method);
  if (!descriptor) return;
  ApiHeader({
    name: IDEMPOTENCY_KEY_HEADER,
    required: true,
    schema: { type: "string", format: "uuid" },
  })(target, method, descriptor);
};

/**
 * Gives a controller method the `Idempotency-Key` header, which every financial write requires.
 * Without it the answer is 400 `IDEMPOTENCY_KEY_REQUIRED`, and `VALIDATION_FAILED` if it is not a
 * UUID.
 */
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const key = context.switchToHttp().getRequest<Request>().get(IDEMPOTENCY_KEY_HEADER);
    if (!key) throw new BadRequestException({ code: IDEMPOTENCY_KEY_REQUIRED });
    const { error } = headersSchema.safeParse({ [IDEMPOTENCY_KEY_HEADER]: key });
    if (error) throw new ZodValidationException(error);
    return key;
  },
  [documentHeader],
);
