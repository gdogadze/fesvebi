import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import * as Sentry from "@sentry/nestjs";
import type { Request, Response } from "express";
import { toProblem } from "./to-problem";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const problem = toProblem(exception);
    if (problem.status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      this.logger.error(exception);
    }
    // Other 5xx errors, such as 503 from /health, are thrown on purpose.
    if (problem.status === Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      const { id } = http.getRequest<Request & { id: string }>();
      Sentry.captureException(exception, { tags: { "x-request-id": id } });
    }
    http.getResponse<Response>().status(problem.status).json(problem);
  }
}
