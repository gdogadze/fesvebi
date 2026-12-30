import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import {
  CurrentSchool,
  RequireSchoolRole,
} from "../../common/decorators/require-school-role.decorator";
import type { School } from "../../generated/prisma/client";
import { RoundDraftDto, SchoolRoundDto } from "./dto/round.dto";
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
}
