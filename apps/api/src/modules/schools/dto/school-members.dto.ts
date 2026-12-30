import {
  pendingInvitationSchema,
  schoolInvitationSchema,
  schoolMembersSchema,
} from "@fesvebi/shared/school-members";
import { createZodDto } from "nestjs-zod";

export class SchoolInvitationDto extends createZodDto(schoolInvitationSchema) {}
export class PendingInvitationDto extends createZodDto(pendingInvitationSchema) {}
export class SchoolMembersDto extends createZodDto(schoolMembersSchema) {}
