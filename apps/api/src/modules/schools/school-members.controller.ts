import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import {
  CurrentSchool,
  RequireSchoolRole,
} from "../../common/decorators/require-school-role.decorator";
import type { SessionUser } from "../../common/guards/request-session";
import type { School } from "../../generated/prisma/client";
import {
  PendingInvitationDto,
  SchoolInvitationDto,
  SchoolMembersDto,
} from "./dto/school-members.dto";
import { SchoolMembersService } from "./school-members.service";

/** Who works in the school that is active in the session. */
@Controller("school")
@RequireSchoolRole("SCHOOL_ADMIN")
export class SchoolMembersController {
  constructor(private readonly members: SchoolMembersService) {}

  @Get("members")
  @ZodResponse({ status: 200, type: SchoolMembersDto })
  list(@CurrentSchool() school: School, @CurrentUser() { id: userId }: SessionUser) {
    return this.members.list(school, userId);
  }

  @Delete("members/:id")
  @HttpCode(204)
  @Audited("member.remove")
  remove(
    @CurrentSchool() school: School,
    @Param("id") id: string,
    @CurrentAuditContext() context: AuditContext,
  ): Promise<void> {
    return this.members.remove(school, id, context);
  }

  @Post("invitations")
  @Audited("member.invite")
  @ZodResponse({ status: 201, type: PendingInvitationDto })
  invite(
    @CurrentSchool() school: School,
    @Body() invited: SchoolInvitationDto,
    @CurrentUser() { id: userId }: SessionUser,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.members.invite(school, invited, userId, context);
  }

  @Delete("invitations/:id")
  @HttpCode(204)
  @Audited("invitation.cancel")
  cancelInvitation(
    @CurrentSchool() school: School,
    @Param("id") id: string,
    @CurrentAuditContext() context: AuditContext,
  ): Promise<void> {
    return this.members.cancelInvitation(school, id, context);
  }
}
