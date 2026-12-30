import { publicSchoolSchema } from "@fesvebi/shared/public-school";
import { createZodDto } from "nestjs-zod";

/** `codec`: the rounds have `bigint` and `Date` in code, and the response is written as JSON. */
export class PublicSchoolDto extends createZodDto(publicSchoolSchema, { codec: true }) {}
