import { createPledgeSchema, pledgeCreatedResponseSchema } from "@fesvebi/shared/pledge";
import { createZodDto } from "nestjs-zod";

export class CreatePledgeDto extends createZodDto(createPledgeSchema) {}
/** `codec`: the service works with `bigint`, and the response is written as JSON. */
export class PledgeCreatedDto extends createZodDto(pledgeCreatedResponseSchema, { codec: true }) {}
