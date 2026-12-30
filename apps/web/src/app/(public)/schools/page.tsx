import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { SchoolResults } from "@/features/schools/components/school-results";
import { SchoolSearchForm } from "@/features/schools/components/school-search-form";
import { loadMunicipalities, loadSchools } from "@/features/schools/load-schools";
import { parseSchoolSearch, searchParamsOf } from "@/features/schools/school-search";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("schools");
  return { title: t("title") };
}

interface SchoolsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SchoolsPage({ searchParams }: SchoolsPageProps) {
  const search = parseSchoolSearch(await searchParams);
  const [t, municipalities, { items, nextCursor }] = await Promise.all([
    getTranslations("schools"),
    loadMunicipalities(),
    loadSchools(search),
  ]);
  return (
    <div className="flex max-w-160 flex-col gap-4 text-[17px]">
      <PageTitle>{t("title")}</PageTitle>
      <SchoolSearchForm
        // A link changes only the address: without a new form the fields would keep the old search.
        key={searchParamsOf(search).toString()}
        search={search}
        municipalities={municipalities}
      />
      <div className="mt-3 flex flex-col gap-4">
        <SchoolResults search={search} schools={items} nextCursor={nextCursor} />
      </div>
    </div>
  );
}
