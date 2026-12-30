import {
  completedFileSchema,
  completeFileSchema,
  presignedFileSchema,
  presignFileSchema,
} from "@fesvebi/shared/files";
import { createZodDto } from "nestjs-zod";

export class PresignFileDto extends createZodDto(presignFileSchema) {}
export class PresignedFileDto extends createZodDto(presignedFileSchema) {}
export class CompleteFileDto extends createZodDto(completeFileSchema) {}
export class CompletedFileDto extends createZodDto(completedFileSchema) {}
