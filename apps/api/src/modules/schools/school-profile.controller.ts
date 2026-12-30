import { Body, Controller, Get, Patch } from "@nestjs/common";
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
import { SchoolProfileDto, SchoolProfileUpdateDto } from "./dto/school-profile.dto";
import { SchoolProfileService } from "./school-profile.service";

/** The school that is active in the session. */
@Controller("school")
export class SchoolProfileController {
  constructor(private readonly profiles: SchoolProfileService) {}

  @Get()
  @RequireSchoolRole("SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT")
  @ZodResponse({ status: 200, type: SchoolProfileDto })
  find(@CurrentSchool() school: School) {
    return this.profiles.describe(school);
  }

  @Patch()
  @RequireSchoolRole("SCHOOL_ADMIN")
  @Audited("school.update")
  @ZodResponse({ status: 200, type: SchoolProfileDto })
  update(
    @CurrentSchool() { id }: School,
    @Body() changes: SchoolProfileUpdateDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.profiles.update(id, changes, context);
  }
}
