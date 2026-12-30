import { roundDraftSchema, schoolRoundSchema } from "@fesvebi/shared/rounds/terms";
import { createZodDto } from "nestjs-zod";

export class RoundDraftDto extends createZodDto(roundDraftSchema) {}
/** `codec`: the service works with `bigint` and `Date`, and the response is written as JSON. */
export class SchoolRoundDto extends createZodDto(schoolRoundSchema, { codec: true }) {}
