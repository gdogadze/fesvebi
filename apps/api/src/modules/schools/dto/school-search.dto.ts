import { schoolPageSchema, schoolSearchQuerySchema } from "@fesvebi/shared/school-search";
import { createZodDto } from "nestjs-zod";

export class SchoolSearchQueryDto extends createZodDto(schoolSearchQuerySchema) {}
export class SchoolPageDto extends createZodDto(schoolPageSchema) {}
