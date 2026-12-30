import { pageQuerySchema } from "@fesvebi/shared/pagination";
import { schoolSuggestionSchema, suggestionPageSchema } from "@fesvebi/shared/school-suggestion";
import { createZodDto } from "nestjs-zod";

export class SchoolSuggestionDto extends createZodDto(schoolSuggestionSchema) {}
export class SuggestionListQueryDto extends createZodDto(pageQuerySchema) {}
export class SuggestionPageDto extends createZodDto(suggestionPageSchema) {}
