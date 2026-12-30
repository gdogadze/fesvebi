import {
  recipientEntityDetailSchema,
  recipientEntitySchema,
  recipientEntityUpdateSchema,
  recipientVerificationSchema,
} from "@fesvebi/shared/recipient";
import { createZodDto } from "nestjs-zod";

export class RecipientDto extends createZodDto(recipientEntitySchema) {}
export class RecipientUpdateDto extends createZodDto(recipientEntityUpdateSchema) {}
export class RecipientDetailDto extends createZodDto(recipientEntityDetailSchema) {}
export class RecipientVerificationDto extends createZodDto(recipientVerificationSchema) {}
