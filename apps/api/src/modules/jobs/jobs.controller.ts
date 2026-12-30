import { Controller, HttpCode, HttpStatus, Post, Res, UseGuards } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Response } from "express";
import { ZodResponse } from "nestjs-zod";
import { Public } from "../../common/decorators/public.decorator";
import { TickDto } from "./dto/tick.dto";
import { JobSecretGuard } from "./job-secret.guard";
import { JobsService } from "./jobs.service";

/** For the scheduled workflow only, so it is not part of the contract with the web. */
@ApiExcludeController()
@Public()
@UseGuards(JobSecretGuard)
@Controller("internal/jobs")
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Post("tick")
  @HttpCode(200)
  @ZodResponse({ status: 200, type: TickDto })
  async tick(@Res({ passthrough: true }) response: Response) {
    const result = await this.jobs.tick();
    // Fails the workflow, and GitHub then sends an email about it (§16).
    if (result.errors > 0) response.status(HttpStatus.INTERNAL_SERVER_ERROR);
    return result;
  }
}
