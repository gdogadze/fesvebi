import { Controller, Get, Query } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import { RequirePlatformRole } from "../../common/decorators/require-platform-role.decorator";
import { SuggestionListQueryDto, SuggestionPageDto } from "./dto/school-suggestion.dto";
import { SchoolSuggestionsService } from "./school-suggestions.service";

@RequirePlatformRole("OPERATOR")
@Controller("operator/suggestions")
export class OperatorSuggestionsController {
  constructor(private readonly suggestions: SchoolSuggestionsService) {}

  @Get()
  @ZodResponse({ status: 200, type: SuggestionPageDto })
  list(@Query() query: SuggestionListQueryDto) {
    return this.suggestions.list(query);
  }
}
