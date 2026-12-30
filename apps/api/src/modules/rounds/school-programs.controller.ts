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
import { ProgramDetailDto, ProgramDto, ProgramUpdateDto } from "./dto/program.dto";
import { ProgramsService } from "./programs.service";

/** The programs of the school that is active in the session. Only its admin changes them. */
@Controller("school/programs")
export class SchoolProgramsController {
  constructor(private readonly programs: ProgramsService) {}

  @Get()
  @RequireSchoolRole("SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT")
  @ZodResponse({ status: 200, type: [ProgramDetailDto] })
  list(@CurrentSchool() { id: schoolId }: School) {
    return this.programs.list(schoolId);
  }

  @Post()
  @RequireSchoolRole("SCHOOL_ADMIN")
  @Audited("program.create")
  @ZodResponse({ status: 201, type: ProgramDetailDto })
  create(
    @CurrentSchool() { id: schoolId }: School,
    @Body() details: ProgramDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.programs.create(schoolId, details, context);
  }

  @Patch(":id")
  @RequireSchoolRole("SCHOOL_ADMIN")
  @Audited("program.update")
  @ZodResponse({ status: 200, type: ProgramDetailDto })
  update(
    @CurrentSchool() { id: schoolId }: School,
    @Param("id") id: string,
    @Body() changes: ProgramUpdateDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.programs.update(schoolId, id, changes, context);
  }
}
