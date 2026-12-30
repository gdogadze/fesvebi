import { Controller, Get } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { Public } from "../../common/decorators/public.decorator";
import { MunicipalityDto } from "./dto/municipality.dto";
import { MunicipalitiesService } from "./municipalities.service";

@Public()
@Controller("municipalities")
export class MunicipalitiesController {
  constructor(private readonly municipalities: MunicipalitiesService) {}

  @Get()
  @ZodResponse({ status: 200, type: [MunicipalityDto] })
  list() {
    return this.municipalities.list();
  }
}
