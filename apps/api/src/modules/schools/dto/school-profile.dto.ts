import { schoolProfileSchema, schoolProfileUpdateSchema } from "@fesvebi/shared/school";
import { createZodDto } from "nestjs-zod";

export class SchoolProfileDto extends createZodDto(schoolProfileSchema) {}
export class SchoolProfileUpdateDto extends createZodDto(schoolProfileUpdateSchema) {}
