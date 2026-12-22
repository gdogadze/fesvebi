import { STATUS_CODES } from "node:http";
import { HttpException, HttpStatus } from "@nestjs/common";
import { ZodValidationException } from "nestjs-zod";
import { ZodError } from "zod";
import type { FieldError, Problem } from "./problem";

/**
 * Turns any thrown value into the public error body. Domain errors set their own code:
 * `new ConflictException({ code: "ROUND_NOT_ACCEPTING_PLEDGES" })`.
 */
export function toProblem(exception: unknown): Problem {
  if (exception instanceof ZodValidationException) {
    return {
      ...problem(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"),
      errors: fieldErrors(exception),
    };
  }
  if (exception instanceof HttpException) {
    const { code, detail } = customFields(exception.getResponse());
    return { ...problem(exception.getStatus(), code), ...(detail && { detail }) };
  }
  return problem(clientErrorStatus(exception) ?? HttpStatus.INTERNAL_SERVER_ERROR);
}

function problem(status: number, code = HttpStatus[status] ?? "UNKNOWN_ERROR"): Problem {
  return { type: "about:blank", title: STATUS_CODES[status] ?? "Error", status, code };
}

function customFields(response: string | object): { code?: string; detail?: string } {
  const { code, detail } = Object(response) as Record<string, unknown>;
  return {
    code: typeof code === "string" ? code : undefined,
    detail: typeof detail === "string" ? detail : undefined,
  };
}

function fieldErrors(exception: ZodValidationException): FieldError[] {
  const error = exception.getZodError();
  if (!(error instanceof ZodError)) return [];
  return error.issues.map(({ path, code, message }) => ({ path: path.join("."), code, message }));
}

/** Express middleware (e.g. the body parser) throws plain errors that carry a 4xx status. */
function clientErrorStatus(exception: unknown): number | undefined {
  const { statusCode } = Object(exception) as { statusCode?: unknown };
  const isClientError = typeof statusCode === "number" && statusCode >= 400 && statusCode < 500;
  return isClientError ? statusCode : undefined;
}
