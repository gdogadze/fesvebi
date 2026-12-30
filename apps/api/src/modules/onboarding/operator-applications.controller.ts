import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePlatformRole } from "../../common/decorators/require-platform-role.decorator";
import type { SessionUser } from "../../common/guards/request-session";
import { ApplicationReviewService } from "./application-review.service";
import {
  ApplicationDetailDto,
  ApplicationListQueryDto,
  ApplicationPageDto,
  ApplicationStateDto,
  RejectApplicationDto,
} from "./dto/school-application.dto";

@RequirePlatformRole("OPERATOR")
@Controller("operator/applications")
export class OperatorApplicationsController {
  constructor(private readonly applications: ApplicationReviewService) {}

  @Get()
  @ZodResponse({ status: 200, type: ApplicationPageDto })
  list(@Query() query: ApplicationListQueryDto) {
    return this.applications.list(query);
  }

  /** Audited, because the answer holds a link to the private letter. */
  @Get(":id")
  @Audited("file.view")
  @ZodResponse({ status: 200, type: ApplicationDetailDto })
  detail(@Param("id") id: string, @CurrentAuditContext() context: AuditContext) {
    return this.applications.detail(id, context);
  }

  @Post(":id/approve")
  @Audited("school_application.approve")
  @ZodResponse({ status: 200, type: ApplicationStateDto })
  approve(
    @Param("id") id: string,
    @CurrentUser() { id: operatorId }: SessionUser,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.applications.approve(id, operatorId, context);
  }

  @Post(":id/reject")
  @Audited("school_application.reject")
  @ZodResponse({ status: 200, type: ApplicationStateDto })
  reject(
    @Param("id") id: string,
    @Body() { reviewNote }: RejectApplicationDto,
    @CurrentUser() { id: operatorId }: SessionUser,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.applications.reject(id, reviewNote, operatorId, context);
  }
}
