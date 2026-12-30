import { invitationQuerySchema, invitationSchema } from "@fesvebi/shared/invitation";
import { createZodDto } from "nestjs-zod";

export class InvitationQueryDto extends createZodDto(invitationQuerySchema) {}
export class InvitationDto extends createZodDto(invitationSchema) {}
