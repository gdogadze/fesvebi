import { Injectable } from "@nestjs/common";
import { newestFirst, toPage } from "../../common/pagination";
import { PrismaService } from "../../common/prisma.service";
import { requireMunicipality } from "../../common/require-municipality";
import type {
  SchoolSuggestionDto,
  SuggestionListQueryDto,
  SuggestionPageDto,
} from "./dto/school-suggestion.dto";

@Injectable()
export class SchoolSuggestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async submit(suggestion: SchoolSuggestionDto): Promise<void> {
    if (suggestion.municipalityId) {
      await requireMunicipality(this.prisma, suggestion.municipalityId);
    }
    await this.prisma.schoolSuggestion.create({ data: suggestion });
  }

  async list(query: SuggestionListQueryDto): Promise<SuggestionPageDto> {
    const rows = await this.prisma.schoolSuggestion.findMany({
      ...newestFirst(query),
      include: { municipality: true },
    });
    return toPage(
      rows,
      query.limit,
      ({ id, schoolName, municipality, message, suggesterEmail, createdAt }) => ({
        id,
        schoolName,
        municipality,
        message,
        suggesterEmail,
        createdAt: createdAt.toISOString(),
      }),
    );
  }
}
