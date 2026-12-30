import { Controller, Get, Param } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { Public } from "../../common/decorators/public.decorator";
import { PublicRoundDto } from "./dto/round.dto";
import { RoundsService } from "./rounds.service";

/** What everyone sees of the rounds. */
@Public()
@Controller("rounds")
export class RoundsController {
  constructor(private readonly rounds: RoundsService) {}

  @Get(":id")
  @ZodResponse({ status: 200, type: PublicRoundDto })
  find(@Param("id") id: string) {
    return this.rounds.findPublic(id);
  }
}
