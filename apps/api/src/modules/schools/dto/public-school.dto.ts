import { publicSchoolSchema } from "@fesvebi/shared/public-school";
import { createZodDto } from "nestjs-zod";

export class PublicSchoolDto extends createZodDto(publicSchoolSchema) {}
