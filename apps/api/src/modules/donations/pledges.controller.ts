import { Controller, Get, Header, Param, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { Public } from "../../common/decorators/public.decorator";
import { DonationsService } from "./donations.service";
import { PledgeStatusDto, PledgeStatusQueryDto } from "./dto/pledge.dto";

/** The status of one pledge, for whoever has the link of the donor. */
@Public()
@Controller("pledges")
export class PledgesController {
  constructor(private readonly donations: DonationsService) {}

  /** Open without a session, but not public data, so no browser or proxy may keep it. */
  @Get(":code")
  @Header("Cache-Control", "no-store")
  @ZodResponse({ status: 200, type: PledgeStatusDto })
  find(@Param("code") code: string, @Query() { t: token }: PledgeStatusQueryDto) {
    return this.donations.findByToken(code, token);
  }
}
