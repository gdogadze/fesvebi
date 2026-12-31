import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { AllowWhenSuspended } from "../../common/decorators/allow-when-suspended.decorator";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { IdempotencyKey } from "../../common/decorators/idempotency-key.decorator";
import {
  CurrentSchool,
  RequireSchoolRole,
} from "../../common/decorators/require-school-role.decorator";
import type { SessionUser } from "../../common/guards/request-session";
import type { School } from "../../generated/prisma/client";
import {
  ConfirmDonationDto,
  DonationConfirmedDto,
  SchoolPledgePageDto,
  SchoolPledgesQueryDto,
} from "./dto/pledge.dto";
import { SchoolPledgesService } from "./school-pledges.service";

/** Only for the accountant: the admin of the school must not see the emails of donors (§10.3). */
@Controller("school")
export class SchoolPledgesController {
  constructor(private readonly pledges: SchoolPledgesService) {}

  @Get("rounds/:id/pledges")
  @RequireSchoolRole("SCHOOL_ACCOUNTANT")
  @ZodResponse({ status: 200, type: SchoolPledgePageDto })
  list(
    @CurrentSchool() { id: schoolId }: School,
    @Param("id") roundId: string,
    @Query() query: SchoolPledgesQueryDto,
  ) {
    return this.pledges.list(schoolId, roundId, query);
  }

  /** Also in a suspended school, because the transfer has already been made (§9.11). */
  @Post("pledges/:id/confirm")
  @HttpCode(200)
  @RequireSchoolRole("SCHOOL_ACCOUNTANT")
  @AllowWhenSuspended()
  @Audited("donation.confirm")
  @ZodResponse({ status: 200, type: DonationConfirmedDto })
  confirm(
    @CurrentSchool() { id: schoolId }: School,
    @CurrentUser() { id: actorId }: SessionUser,
    @Param("id") pledgeId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body() transfer: ConfirmDonationDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.pledges.confirm(schoolId, pledgeId, transfer, {
      idempotencyKey,
      context: { ...context, actorId },
    });
  }
}
