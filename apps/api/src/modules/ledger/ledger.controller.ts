import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { IdempotencyKey } from "../../common/decorators/idempotency-key.decorator";
import { RequirePlatformRole } from "../../common/decorators/require-platform-role.decorator";
import type { SessionUser } from "../../common/guards/request-session";
import {
  CorrectLedgerEntryDto,
  LedgerCorrectedDto,
  LedgerEntriesQueryDto,
  LedgerEntryPageDto,
} from "./dto/ledger.dto";
import { LedgerService } from "./ledger.service";

/** The ledger of any round. A school cannot correct it: its accountant tells the operator (§7.4). */
@RequirePlatformRole("OPERATOR")
@Controller("operator")
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}

  @Get("rounds/:id/ledger")
  @ZodResponse({ status: 200, type: LedgerEntryPageDto })
  list(@Param("id") roundId: string, @Query() query: LedgerEntriesQueryDto) {
    return this.ledger.listEntries(roundId, query);
  }

  @Post("ledger/:entryId/corrections")
  @Audited("ledger.correct")
  @ZodResponse({ status: 201, type: LedgerCorrectedDto })
  async correct(
    @CurrentUser() { id: actorId }: SessionUser,
    @Param("entryId") entryId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body() correction: CorrectLedgerEntryDto,
    @CurrentAuditContext() context: AuditContext,
  ) {
    const { id, amountTetri } = await this.ledger.correct(
      { idempotencyKey, context: { ...context, actorId } },
      { ...correction, entryId },
    );
    return { id, relatedEntryId: entryId, amountTetri };
  }
}
