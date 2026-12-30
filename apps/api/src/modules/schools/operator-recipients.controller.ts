import { Body, Controller, HttpCode, Param, Post } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePlatformRole } from "../../common/decorators/require-platform-role.decorator";
import type { SessionUser } from "../../common/guards/request-session";
import { RecipientDetailDto, RecipientVerificationDto } from "./dto/recipient.dto";
import { RecipientsService } from "./recipients.service";

/** The operator reads the bank details in the detail of the school, and verifies them here. */
@RequirePlatformRole("OPERATOR")
@Controller("operator/recipients")
export class OperatorRecipientsController {
  constructor(private readonly recipients: RecipientsService) {}

  @Post(":id/verify")
  @HttpCode(200)
  @Audited("recipient.verify")
  @ZodResponse({ status: 200, type: RecipientDetailDto })
  verify(
    @Param("id") id: string,
    @Body() { revision }: RecipientVerificationDto,
    @CurrentUser() { id: operatorId }: SessionUser,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.recipients.verify(id, revision, operatorId, context);
  }
}
