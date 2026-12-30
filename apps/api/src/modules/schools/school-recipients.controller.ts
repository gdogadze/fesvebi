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
import { RecipientDetailDto, RecipientDto, RecipientUpdateDto } from "./dto/recipient.dto";
import { RecipientsService } from "./recipients.service";

/** The bank details of the school that is active in the session. */
@Controller("school/recipients")
@RequireSchoolRole("SCHOOL_ADMIN")
export class SchoolRecipientsController {
  constructor(private readonly recipients: RecipientsService) {}

  @Get()
  @ZodResponse({ status: 200, type: [RecipientDetailDto] })
  list(@CurrentSchool() { id: schoolId }: School) {
    return this.recipients.list(schoolId);
  }

  @Post()
  @Audited("recipient.create")
  @ZodResponse({ status: 201, type: RecipientDetailDto })
  create(
    @CurrentSchool() { id: schoolId }: School,
    @Body() details: RecipientDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.recipients.create(schoolId, details, context);
  }

  @Patch(":id")
  @Audited("recipient.update")
  @ZodResponse({ status: 200, type: RecipientDetailDto })
  update(
    @CurrentSchool() { id: schoolId }: School,
    @Param("id") id: string,
    @Body() changes: RecipientUpdateDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.recipients.update(schoolId, id, changes, context);
  }
}
