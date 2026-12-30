import { Body, Controller, Post } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { Public } from "../../common/decorators/public.decorator";
import { RequireTurnstile } from "../../common/decorators/require-turnstile.decorator";
import { SchoolApplicationDto, SubmittedApplicationDto } from "./dto/school-application.dto";
import { SchoolApplicationsService } from "./school-applications.service";

@Controller("school-applications")
export class SchoolApplicationsController {
  constructor(private readonly applications: SchoolApplicationsService) {}

  @Public()
  @Post()
  @RequireTurnstile()
  @ZodResponse({ status: 201, type: SubmittedApplicationDto })
  submit(@Body() body: SchoolApplicationDto) {
    return this.applications.submit(body);
  }
}
