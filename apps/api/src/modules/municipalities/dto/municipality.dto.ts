import { municipalitySchema } from "@fesvebi/shared/municipality";
import { createZodDto } from "nestjs-zod";

export class MunicipalityDto extends createZodDto(municipalitySchema) {}
