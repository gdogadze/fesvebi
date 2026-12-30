import {
  operatorRoundListQuerySchema,
  operatorRoundPageSchema,
} from "@fesvebi/shared/rounds/operator-round";
import { publicRoundSchema } from "@fesvebi/shared/rounds/public-round";
import { roundDraftSchema, schoolRoundSchema } from "@fesvebi/shared/rounds/terms";
import { roundTransitionSchema } from "@fesvebi/shared/rounds/transitions";
import { createZodDto } from "nestjs-zod";

export class RoundDraftDto extends createZodDto(roundDraftSchema) {}
export class RoundTransitionDto extends createZodDto(roundTransitionSchema) {}
/** `codec`: the service works with `bigint` and `Date`, and the response is written as JSON. */
export class SchoolRoundDto extends createZodDto(schoolRoundSchema, { codec: true }) {}
/** `codec` for the same reason. */
export class PublicRoundDto extends createZodDto(publicRoundSchema, { codec: true }) {}
export class OperatorRoundListQueryDto extends createZodDto(operatorRoundListQuerySchema) {}
/** `codec` for the same reason. */
export class OperatorRoundPageDto extends createZodDto(operatorRoundPageSchema, { codec: true }) {}
