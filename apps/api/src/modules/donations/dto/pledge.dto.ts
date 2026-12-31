import { pageQuerySchema } from "@fesvebi/shared/pagination";
import {
  createPledgeSchema,
  myPledgePageSchema,
  pledgeCreatedResponseSchema,
  pledgeStatusQuerySchema,
  pledgeStatusResponseSchema,
} from "@fesvebi/shared/pledge";
import { createZodDto } from "nestjs-zod";

export class CreatePledgeDto extends createZodDto(createPledgeSchema) {}
/** `codec`: the service works with `bigint`, and the response is written as JSON. */
export class PledgeCreatedDto extends createZodDto(pledgeCreatedResponseSchema, { codec: true }) {}

export class PledgeStatusQueryDto extends createZodDto(pledgeStatusQuerySchema) {}
/** `codec` for the same reason. */
export class PledgeStatusDto extends createZodDto(pledgeStatusResponseSchema, { codec: true }) {}

export class MyPledgesQueryDto extends createZodDto(pageQuerySchema) {}
/** `codec` for the same reason. */
export class MyPledgePageDto extends createZodDto(myPledgePageSchema, { codec: true }) {}
