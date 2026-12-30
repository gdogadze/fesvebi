import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePlatformRole } from "../../common/decorators/require-platform-role.decorator";
import type { SessionUser } from "../../common/guards/request-session";
import {
  OperatorInvitationDto,
  OperatorSchoolDetailDto,
  OperatorSchoolListQueryDto,
  OperatorSchoolPageDto,
  OperatorSchoolUpdateDto,
} from "./dto/operator-school.dto";
import { PendingInvitationDto } from "./dto/school-members.dto";
import { OperatorSchoolsService } from "./operator-schools.service";

@RequirePlatformRole("OPERATOR")
@Controller("operator/schools")
export class OperatorSchoolsController {
  constructor(private readonly schools: OperatorSchoolsService) {}

  @Get()
  @ZodResponse({ status: 200, type: OperatorSchoolPageDto })
  list(@Query() query: OperatorSchoolListQueryDto) {
    return this.schools.list(query);
  }

  @Get(":id")
  @ZodResponse({ status: 200, type: OperatorSchoolDetailDto })
  detail(@Param("id") id: string, @CurrentUser() { id: operatorId }: SessionUser) {
    return this.schools.detail(id, operatorId);
  }

  @Patch(":id")
  @Audited("school.update")
  @ZodResponse({ status: 200, type: OperatorSchoolDetailDto })
  update(
    @Param("id") id: string,
    @Body() changes: OperatorSchoolUpdateDto,
    @CurrentUser() { id: operatorId }: SessionUser,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.schools.update(id, changes, operatorId, context);
  }

  @Post(":id/suspend")
  @Audited("school.suspend")
  @ZodResponse({ status: 200, type: OperatorSchoolDetailDto })
  suspend(
    @Param("id") id: string,
    @CurrentUser() { id: operatorId }: SessionUser,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.schools.changeStatus(id, "SUSPENDED", operatorId, context);
  }

  @Post(":id/reactivate")
  @Audited("school.reactivate")
  @ZodResponse({ status: 200, type: OperatorSchoolDetailDto })
  reactivate(
    @Param("id") id: string,
    @CurrentUser() { id: operatorId }: SessionUser,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.schools.changeStatus(id, "ACTIVE", operatorId, context);
  }

  @Post(":id/invitations")
  @Audited("member.invite")
  @ZodResponse({ status: 201, type: PendingInvitationDto })
  invite(
    @Param("id") id: string,
    @Body() { email }: OperatorInvitationDto,
    @CurrentUser() { id: operatorId }: SessionUser,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.schools.inviteAdmin(id, email, operatorId, context);
  }

  @Delete(":id/invitations/:invitationId")
  @HttpCode(204)
  @Audited("invitation.cancel")
  cancelInvitation(
    @Param("id") id: string,
    @Param("invitationId") invitationId: string,
    @CurrentAuditContext() context: AuditContext,
  ): Promise<void> {
    return this.schools.cancelInvitation(id, invitationId, context);
  }
}
