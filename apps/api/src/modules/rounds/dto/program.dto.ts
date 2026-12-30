import { programDetailSchema, programSchema, programUpdateSchema } from "@fesvebi/shared/program";
import { createZodDto } from "nestjs-zod";

export class ProgramDto extends createZodDto(programSchema) {}
export class ProgramUpdateDto extends createZodDto(programUpdateSchema) {}
export class ProgramDetailDto extends createZodDto(programDetailSchema) {}
