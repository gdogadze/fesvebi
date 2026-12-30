import {
  schoolApplicationSchema,
  submittedApplicationSchema,
} from "@fesvebi/shared/school-application";
import { createZodDto } from "nestjs-zod";

export class SchoolApplicationDto extends createZodDto(schoolApplicationSchema) {}
export class SubmittedApplicationDto extends createZodDto(submittedApplicationSchema) {}
