import { Controller, Get, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { SessionUser } from "../../common/guards/request-session";
import { InvitationDto, InvitationQueryDto } from "./dto/invitation.dto";
import { InvitationsService } from "./invitations.service";

/** Only shows an invitation. Accepting it is Better Auth's `/organization/accept-invitation`. */
@Controller("invitation")
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get()
  @ZodResponse({ status: 200, type: InvitationDto })
  find(@Query() { token }: InvitationQueryDto, @CurrentUser() { id: userId }: SessionUser) {
    return this.invitations.find(token, userId);
  }
}
