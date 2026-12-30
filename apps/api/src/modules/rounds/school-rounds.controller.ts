import { Body, Controller, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { AllowWhenSuspended } from "../../common/decorators/allow-when-suspended.decorator";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import {
  CurrentSchool,
  CurrentSchoolRole,
  RequireSchoolRole,
} from "../../common/decorators/require-school-role.decorator";
import type { School } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";
import { RoundDraftDto, RoundTransitionDto, SchoolRoundDto } from "./dto/round.dto";
import { RoundsService } from "./rounds.service";

/** The rounds of the school that is active in the session. Only its admin changes them. */
@Controller("school/rounds")
export class SchoolRoundsController {
  constructor(private readonly rounds: RoundsService) {}

  @Get()
  @RequireSchoolRole("SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT")
  @ZodResponse({ status: 200, type: [SchoolRoundDto] })
  list(@CurrentSchool() { id: schoolId }: School) {
    return this.rounds.list(schoolId);
  }

  @Post()
  @RequireSchoolRole("SCHOOL_ADMIN")
  @Audited("round.create")
  @ZodResponse({ status: 201, type: SchoolRoundDto })
  create(
    @CurrentSchool() { id: schoolId }: School,
    @Body() terms: RoundDraftDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.rounds.create(schoolId, terms, context);
  }

  @Patch(":id")
  @RequireSchoolRole("SCHOOL_ADMIN")
  @Audited("round.update")
  @ZodResponse({ status: 200, type: SchoolRoundDto })
  update(
    @CurrentSchool() { id: schoolId }: School,
    @Param("id") id: string,
    @Body() changes: RoundDraftDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.rounds.update(schoolId, id, changes, context);
  }

  /** The service refuses what a suspended school may not do. */
  @Post(":id/transitions")
  @HttpCode(200)
  @RequireSchoolRole("SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT")
  @AllowWhenSuspended()
  @Audited("round.transition")
  @ZodResponse({ status: 200, type: SchoolRoundDto })
  transition(
    @CurrentSchool() { id: schoolId }: School,
    @CurrentSchoolRole() role: SchoolRole,
    @Param("id") id: string,
    @Body() request: RoundTransitionDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.rounds.transition(id, request, { role, schoolId }, context);
  }
}
