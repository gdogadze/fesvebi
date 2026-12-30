import {
  operatorInvitationSchema,
  operatorSchoolDetailSchema,
  operatorSchoolListQuerySchema,
  operatorSchoolPageSchema,
  operatorSchoolUpdateSchema,
} from "@fesvebi/shared/operator-school";
import { createZodDto } from "nestjs-zod";

export class OperatorSchoolListQueryDto extends createZodDto(operatorSchoolListQuerySchema) {}
export class OperatorSchoolPageDto extends createZodDto(operatorSchoolPageSchema) {}
export class OperatorSchoolDetailDto extends createZodDto(operatorSchoolDetailSchema) {}
export class OperatorSchoolUpdateDto extends createZodDto(operatorSchoolUpdateSchema) {}
export class OperatorInvitationDto extends createZodDto(operatorInvitationSchema) {}
