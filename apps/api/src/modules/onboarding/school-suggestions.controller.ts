import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { Public } from "../../common/decorators/public.decorator";
import { RequireTurnstile } from "../../common/decorators/require-turnstile.decorator";
import { SchoolSuggestionDto } from "./dto/school-suggestion.dto";
import { SchoolSuggestionsService } from "./school-suggestions.service";

@Controller("school-suggestions")
export class SchoolSuggestionsController {
  constructor(private readonly suggestions: SchoolSuggestionsService) {}

  @Public()
  @Post()
  @HttpCode(204)
  @RequireTurnstile()
  submit(@Body() body: SchoolSuggestionDto): Promise<void> {
    return this.suggestions.submit(body);
  }
}
