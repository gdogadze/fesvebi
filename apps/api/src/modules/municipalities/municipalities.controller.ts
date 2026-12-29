import { Controller, Get } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { MunicipalityDto } from "./dto/municipality.dto";
import { MunicipalitiesService } from "./municipalities.service";

@Controller("municipalities")
export class MunicipalitiesController {
  constructor(private readonly municipalities: MunicipalitiesService) {}

  @Get()
  @ZodResponse({ status: 200, type: [MunicipalityDto] })
  list() {
    return this.municipalities.list();
  }
}
