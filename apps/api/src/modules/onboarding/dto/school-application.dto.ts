import {
  applicationDetailSchema,
  applicationListQuerySchema,
  applicationPageSchema,
  applicationStateSchema,
  rejectApplicationSchema,
  schoolApplicationSchema,
} from "@fesvebi/shared/school-application";
import { createZodDto } from "nestjs-zod";

export class SchoolApplicationDto extends createZodDto(schoolApplicationSchema) {}
export class ApplicationStateDto extends createZodDto(applicationStateSchema) {}
export class ApplicationListQueryDto extends createZodDto(applicationListQuerySchema) {}
export class ApplicationPageDto extends createZodDto(applicationPageSchema) {}
export class ApplicationDetailDto extends createZodDto(applicationDetailSchema) {}
export class RejectApplicationDto extends createZodDto(rejectApplicationSchema) {}
