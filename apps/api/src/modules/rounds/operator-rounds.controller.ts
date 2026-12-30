import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import { RequirePlatformRole } from "../../common/decorators/require-platform-role.decorator";
import {
  OperatorRoundListQueryDto,
  OperatorRoundPageDto,
  RoundTransitionDto,
  SchoolRoundDto,
} from "./dto/round.dto";
import { RoundsService } from "./rounds.service";

/** The rounds of all schools. */
@RequirePlatformRole("OPERATOR")
@Controller("operator/rounds")
export class OperatorRoundsController {
  constructor(private readonly rounds: RoundsService) {}

  @Get()
  @ZodResponse({ status: 200, type: OperatorRoundPageDto })
  list(@Query() query: OperatorRoundListQueryDto) {
    return this.rounds.listOfAllSchools(query);
  }

  @Post(":id/transitions")
  @HttpCode(200)
  @Audited("round.transition")
  @ZodResponse({ status: 200, type: SchoolRoundDto })
  transition(
    @Param("id") id: string,
    @Body() request: RoundTransitionDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    return this.rounds.transition(id, request, { role: "OPERATOR" }, context);
  }
}
