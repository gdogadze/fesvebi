import {
  correctLedgerEntrySchema,
  ledgerCorrectedResponseSchema,
  ledgerEntryPageSchema,
} from "@fesvebi/shared/ledger";
import { pageQuerySchema } from "@fesvebi/shared/pagination";
import { createZodDto } from "nestjs-zod";

export class LedgerEntriesQueryDto extends createZodDto(pageQuerySchema) {}
/** `codec`: the service works with `bigint`, and the response is written as JSON. */
export class LedgerEntryPageDto extends createZodDto(ledgerEntryPageSchema, { codec: true }) {}
export class CorrectLedgerEntryDto extends createZodDto(correctLedgerEntrySchema) {}
/** `codec` for the same reason. */
export class LedgerCorrectedDto extends createZodDto(ledgerCorrectedResponseSchema, {
  codec: true,
}) {}
