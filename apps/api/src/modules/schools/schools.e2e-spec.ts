import { firstDayCodec, lastDayCodec } from "@fesvebi/shared/day";
import { roundStatusSchema } from "@fesvebi/shared/rounds/status";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createFile } from "../../../test/factories/file.factory";
import { createMunicipality } from "../../../test/factories/municipality.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import type { SchoolPageDto } from "./dto/school-search.dto";

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp();
});

beforeEach(async () => {
  await test.prisma.fileObject.deleteMany();
  await test.prisma.round.deleteMany();
  await test.prisma.scholarshipProgram.deleteMany();
  await test.prisma.schoolSlug.deleteMany();
  await test.prisma.school.deleteMany();
  await test.prisma.organization.deleteMany();
});

afterAll(() => test.app.close());

const get = (query: object = {}) =>
  request(test.app.getHttpServer()).get("/api/v1/schools").query(query);

async function search(query: object = {}): Promise<SchoolPageDto> {
  return (await get(query).expect(200)).body as SchoolPageDto;
}
const namesFor = async (query: object) => (await search(query)).items.map(({ name }) => name);
const addSchools = async (...names: string[]) => {
  for (const name of names) await createSchool(test.prisma, { name });
};

describe("GET /api/v1/schools", () => {
  it("shows everyone the public fields only", async () => {
    const municipality = await createMunicipality(test.prisma);
    const school = await createSchool(test.prisma, {
      name: "სატესტო სკოლა",
      municipalityId: municipality.id,
      address: "სატესტო ქუჩა 1",
    });
    const logo = await createFile(test.prisma, "SCHOOL_LOGO", school.id);
    await test.prisma.school.update({
      where: { id: school.id },
      data: { logoFileId: logo.id },
    });

    expect(await search()).toEqual({
      items: [
        {
          slug: school.slug,
          name: school.name,
          municipality: { nameKa: municipality.nameKa },
          logoUrl: `http://unused.invalid/${logo.key}`,
        },
      ],
      nextCursor: null,
    });
  });

  it("lists the schools in alphabetical order, without a logo when there is none", async () => {
    await addSchools("ვარდის სკოლა", "ალუბლის სკოლა", "ბზის სკოლა");

    const { items } = await search({ q: " ", municipalityId: "" });

    expect(items.map(({ name }) => name)).toEqual(["ალუბლის სკოლა", "ბზის სკოლა", "ვარდის სკოლა"]);
    expect(items[0]?.logoUrl).toBeNull();
  });

  it.each([
    ["the start of a word", "ალუბ"],
    ["the middle of a word", "ლუბლი"],
    ["a word with a wrong letter", "ალუპლის"],
    ["a word without a letter", "ალბლის"],
    ["two characters", "ლუ"],
    ["one digit", "7"],
  ])("finds a school by %s", async (_what, q) => {
    await addSchools("ალუბლის N7 სკოლა", "ვარდის N5 სკოლა");

    expect(await namesFor({ q })).toEqual(["ალუბლის N7 სკოლა"]);
  });

  it("puts the best match first", async () => {
    await addSchools("ალუბრის სკოლა", "სატესტო სკოლა ალუბლის ბაღთან");

    expect(await namesFor({ q: "ალუბლის" })).toEqual([
      "სატესტო სკოლა ალუბლის ბაღთან",
      "ალუბრის სკოლა",
    ]);
  });

  it.each(["%", "_", "\\"])("takes %s literally", async (q) => {
    await addSchools("სატესტო სკოლა");

    expect(await namesFor({ q })).toEqual([]);
  });

  it("filters by municipality, also together with a name", async () => {
    const { id: municipalityId } = await createMunicipality(test.prisma);
    await createSchool(test.prisma, { name: "ალუბლის სკოლა", municipalityId });
    await createSchool(test.prisma, { name: "ვარდის სკოლა", municipalityId });
    await addSchools("ალუბლის სხვა სკოლა");

    expect(await namesFor({ municipalityId })).toEqual(["ალუბლის სკოლა", "ვარდის სკოლა"]);
    expect(await namesFor({ municipalityId, q: "ალუბლის" })).toEqual(["ალუბლის სკოლა"]);
    expect(await namesFor({ municipalityId: "unknown" })).toEqual([]);
  });

  it.each([{}, { q: "სატესტო" }])(
    "gives every school once, page by page, for the query %j",
    async (query) => {
      const names = ["გ", "ა", "ა", "ბ", "ა"].map((letter) => `სატესტო სკოლა ${letter}`);
      await addSchools(...names);

      const slugs: string[] = [];
      let cursor: string | null | undefined;
      do {
        const page = await search({ ...query, limit: 2, cursor });
        slugs.push(...page.items.map(({ slug }) => slug));
        cursor = page.nextCursor;
      } while (cursor);

      const all = await search(query);
      expect(all.items.map(({ name }) => name)).toEqual([...names].sort());
      expect(slugs).toEqual(all.items.map(({ slug }) => slug));
    },
  );

  it("misses no school when the first one of the next page is suspended meanwhile", async () => {
    await addSchools("ა სკოლა", "ბ სკოლა", "გ სკოლა");
    const { nextCursor } = await search({ limit: 1 });
    await test.prisma.school.updateMany({
      where: { name: "ბ სკოლა" },
      data: { status: "SUSPENDED" },
    });

    expect(await namesFor({ limit: 1, cursor: nextCursor })).toEqual(["გ სკოლა"]);
  });

  it("hides a suspended school, with a search and without one", async () => {
    await createSchool(test.prisma, { name: "ალუბლის სკოლა", status: "SUSPENDED" });

    expect(await namesFor({})).toEqual([]);
    expect(await namesFor({ q: "ალუბლის" })).toEqual([]);
  });

  it("refuses a query that is too long and a page that is too big", async () => {
    await get({ q: "ა".repeat(201) }).expect(400);
    await get({ limit: 101 }).expect(400);
  });
});

it("has a trigram index on the name of a school", async () => {
  const indexes = await test.prisma.$queryRaw<{ indexdef: string }[]>`
    SELECT indexdef FROM pg_indexes WHERE indexname = 'school_name_idx'`;

  expect(indexes[0]?.indexdef).toContain("USING gin (name gin_trgm_ops)");
});

describe("GET /api/v1/schools/:slug", () => {
  const getSchool = (slug: string) =>
    request(test.app.getHttpServer()).get(`/api/v1/schools/${slug}`);
  const find = async (slug: string) =>
    (await getSchool(slug).expect(200)).body as { rounds: { status: string }[] };

  it("shows everyone the public fields only", async () => {
    const municipality = await createMunicipality(test.prisma);
    const school = await createSchool(test.prisma, {
      municipalityId: municipality.id,
      address: "სატესტო ქუჩა 1",
      description: "სატესტო აღწერა",
    });
    const logo = await createFile(test.prisma, "SCHOOL_LOGO", school.id);
    await test.prisma.school.update({
      where: { id: school.id },
      data: { logoFileId: logo.id },
    });

    expect(await find(school.slug)).toEqual({
      slug: school.slug,
      name: school.name,
      municipality: { nameKa: municipality.nameKa },
      address: "სატესტო ქუჩა 1",
      description: "სატესტო აღწერა",
      logoUrl: `http://unused.invalid/${logo.key}`,
      suspended: false,
      rounds: [],
    });
  });

  it("lists its public rounds, the newest first, and no rounds of another school", async () => {
    const school = await createSchool(test.prisma);
    const { id: programId } = await createProgram(test.prisma, { schoolId: school.id });
    const other = await createSchool(test.prisma);
    const otherProgram = await createProgram(test.prisma, { schoolId: other.id });
    await createRound(test.prisma, { programId: otherProgram.id, status: "FUNDRAISING" });
    for (const [index, status] of roundStatusSchema.options.entries()) {
      await createRound(test.prisma, { programId, number: index + 1, status });
    }
    const { id } = await createRound(test.prisma, {
      programId,
      number: 9,
      status: "FUNDRAISING",
      goalTetri: 100000n,
      fundraisingStartsAt: firstDayCodec.decode("2027-01-15"),
      fundraisingEndsAt: lastDayCodec.decode("2027-02-15"),
      reviewNote: "TEST-NOTE",
    });

    const { rounds } = await find(school.slug);

    expect(rounds[0]).toEqual({
      id,
      number: 9,
      status: "FUNDRAISING",
      goalTetri: "100000",
      confirmedTetri: "0",
      fundraisingStartsAt: "2027-01-15",
      fundraisingEndsAt: "2027-02-15",
      program: { title: "სატესტო პროგრამა" },
    });
    expect(rounds.slice(1).map(({ status }) => status)).toEqual([
      "CANCELLED",
      "SUSPENDED",
      "CLOSED",
      "DISBURSING",
      "FUNDRAISING",
      "READY",
    ]);
  });

  it("finds a school by an old slug and answers with the current one", async () => {
    const { id, name } = await createSchool(test.prisma, { slug: "old-slug" });
    await test.prisma.school.update({
      where: { id },
      data: { slug: "current-slug", slugs: { create: { slug: "current-slug" } } },
    });

    for (const slug of ["old-slug", "current-slug"]) {
      expect(await find(slug)).toMatchObject({ slug: "current-slug", name });
    }

    await test.prisma.school.update({ where: { id }, data: { slug: "old-slug" } });
    for (const slug of ["old-slug", "current-slug"]) {
      expect(await find(slug)).toMatchObject({ slug: "old-slug", name });
    }
  });

  it("shows a suspended school as suspended", async () => {
    const { slug } = await createSchool(test.prisma, { status: "SUSPENDED" });

    expect(await find(slug)).toMatchObject({ slug, suspended: true, logoUrl: null });
  });

  it("does not know a slug that no school has ever had", async () => {
    const response = await getSchool("unknown-slug").expect(404);

    expect(response.body).toMatchObject({ status: 404, code: "SCHOOL_NOT_FOUND" });
  });
});
