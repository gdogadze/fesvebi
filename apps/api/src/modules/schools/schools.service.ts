import { SCHOOL_NOT_FOUND } from "@fesvebi/shared/public-school";
import { Injectable, NotFoundException } from "@nestjs/common";
import { toPage } from "../../common/pagination";
import { PrismaService } from "../../common/prisma.service";
import { Prisma } from "../../generated/prisma/client";
import { FilesService } from "../files/files.service";
import { RoundsService } from "../rounds/rounds.service";
import type { SchoolPageDto, SchoolSearchQueryDto } from "./dto/school-search.dto";

/**
 * How close a word of a name has to be to the search, from 0 to 1. With the default of Postgres,
 * 0.6, one wrong letter in a word of seven already hides the school.
 */
const WORD_SIMILARITY = "0.4";

interface FoundSchool {
  id: string;
  slug: string;
  name: string;
  logoFileId: string | null;
  municipalityName: string;
}

@Injectable()
export class SchoolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly rounds: RoundsService,
  ) {}

  /** The best matches come first; without a name the list is alphabetical. */
  async search({ q, municipalityId, cursor, limit }: SchoolSearchQueryDto): Promise<SchoolPageDto> {
    // The ID makes the order total. Without that a school could repeat or be missed between pages.
    const position = Prisma.sql`${q ? distanceFrom(q) : Prisma.sql`0`}, s.name, s.id`;
    const conditions = [Prisma.sql`s.status = 'ACTIVE'`];
    if (q) conditions.push(nameMatches(q));
    if (municipalityId) conditions.push(Prisma.sql`s."municipalityId" = ${municipalityId}`);
    if (cursor) {
      // The position of the cursor is read again, so it does not matter that the school may have
      // been suspended since the previous page.
      conditions.push(
        Prisma.sql`(${position}) >= (SELECT ${position} FROM school s WHERE s.id = ${cursor})`,
      );
    }
    const [, rows] = await this.prisma.$transaction([
      // The index works only with `<%`, which takes its limit from this setting.
      this.prisma
        .$queryRaw`SELECT set_config('pg_trgm.word_similarity_threshold', ${WORD_SIMILARITY}, true)`,
      this.prisma.$queryRaw<FoundSchool[]>`
      SELECT s.id, s.slug, s.name, s."logoFileId", m."nameKa" AS "municipalityName"
      FROM school s
      JOIN "Municipality" m ON m.id = s."municipalityId"
      WHERE ${Prisma.join(conditions, " AND ")}
      ORDER BY (${position})
      LIMIT ${limit + 1}`,
    ]);
    const logoUrls = await this.files.getPublicUrls(
      rows.flatMap(({ logoFileId }) => logoFileId ?? []),
    );
    return toPage(rows, limit, ({ slug, name, municipalityName, logoFileId }) => ({
      slug,
      name,
      municipality: { nameKa: municipalityName },
      logoUrl: (logoFileId && logoUrls.get(logoFileId)) || null,
    }));
  }

  /** Also finds a school by an old slug, and a suspended one: its page stays open. */
  async findBySlug(slug: string) {
    const school = await this.prisma.school.findFirst({
      where: { slugs: { some: { slug } } },
      include: { municipality: true },
    });
    if (!school) throw new NotFoundException({ code: SCHOOL_NOT_FOUND });
    const { name, municipality, address, description, logoFileId, status } = school;
    return {
      slug: school.slug,
      name,
      municipality: { nameKa: municipality.nameKa },
      address,
      description,
      logoUrl: logoFileId ? await this.files.getPublicUrl(logoFileId) : null,
      suspended: status === "SUSPENDED",
      rounds: await this.rounds.listPublic(school.id),
    };
  }
}

/**
 * `<%` finds a misspelt word anywhere in the name. `ILIKE` adds the middle of a word and names of
 * one or two characters, which have too few trigrams to compare. Both use the GIN index.
 */
function nameMatches(q: string): Prisma.Sql {
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  return Prisma.sql`(s.name ILIKE ${pattern} OR ${q} <% s.name)`;
}

/** Not `similarity`: that one also counts the rest of the name, so it prefers short names. */
function distanceFrom(q: string): Prisma.Sql {
  return Prisma.sql`-word_similarity(${q}, s.name)`;
}
