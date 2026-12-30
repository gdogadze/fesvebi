import { Controller, Get, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { Public } from "../../common/decorators/public.decorator";
import { SchoolPageDto, SchoolSearchQueryDto } from "./dto/school-search.dto";
import { SchoolsService } from "./schools.service";

/** What everyone sees of the schools. */
@Public()
@Controller("schools")
export class SchoolsController {
  constructor(private readonly schools: SchoolsService) {}

  @Get()
  @ZodResponse({ status: 200, type: SchoolPageDto })
  list(@Query() query: SchoolSearchQueryDto) {
    return this.schools.search(query);
  }
}
