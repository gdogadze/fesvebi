import { Controller, Get, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { SessionUser } from "../../common/guards/request-session";
import { DonationsService } from "./donations.service";
import { MyPledgePageDto, MyPledgesQueryDto } from "./dto/pledge.dto";

/** The donations of the signed-in user. */
@Controller("me/pledges")
export class MyPledgesController {
  constructor(private readonly donations: DonationsService) {}

  @Get()
  @ZodResponse({ status: 200, type: MyPledgePageDto })
  list(@CurrentUser() { id }: SessionUser, @Query() query: MyPledgesQueryDto) {
    return this.donations.listOfDonor(id, query);
  }
}
