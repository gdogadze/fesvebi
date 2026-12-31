import { Body, Controller, Param, Post } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { IdempotencyKey } from "../../common/decorators/idempotency-key.decorator";
import {
  CurrentVisitor,
  OptionalSession,
  type Visitor,
} from "../../common/decorators/optional-session.decorator";
import { RequireTurnstile } from "../../common/decorators/require-turnstile.decorator";
import { DonationsService } from "./donations.service";
import { CreatePledgeDto, PledgeCreatedDto } from "./dto/pledge.dto";

@Controller("rounds/:id/pledges")
export class DonationsController {
  constructor(private readonly donations: DonationsService) {}

  /** Not `@Public()`: the pledge of a signed-in donor belongs to the account. */
  @Post()
  @OptionalSession()
  @RequireTurnstile()
  @ZodResponse({ status: 201, type: PledgeCreatedDto })
  create(
    @Param("id") roundId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body() pledge: CreatePledgeDto,
    @CurrentVisitor() { userId }: Visitor,
  ) {
    return this.donations.createPledge({ ...pledge, roundId, idempotencyKey, donorUserId: userId });
  }
}
