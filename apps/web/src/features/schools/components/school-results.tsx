import type { SchoolListItem } from "@fesvebi/shared/school-search";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { type SchoolSearch, searchParamsOf } from "../school-search";
import { NoSchools } from "./no-schools";
import { SchoolLogo } from "./school-logo";
import { TextLink } from "@/components/text-link";

interface SchoolResultsProps {
  search: SchoolSearch;
  schools: SchoolListItem[];
  nextCursor: string | null;
}

export function SchoolResults({ search, schools, nextCursor }: SchoolResultsProps) {
  const t = useTranslations();
  if (schools.length === 0) return <NoSchools search={search} />;
  return (
    <>
      <ul aria-label={t("schools.found")}>
        {schools.map(({ slug, name, municipality, logoUrl }) => (
          <li key={slug} className="border-t">
            <Link
              href={`/schools/${slug}`}
              className="flex items-center gap-4 rounded-md py-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <SchoolLogo url={logoUrl} />
              <span className="min-w-0 wrap-anywhere">
                <strong className="block text-[19px] leading-[1.35] font-bold">{name}</strong>
                <span className="text-base text-muted-foreground">{municipality.nameKa}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {nextCursor && (
        <Button asChild variant="outline" className="self-start">
          {/* Not a `Link`: the title stays the same, so only a full load announces the new page. */}
          <a href={`/schools?${searchParamsOf({ ...search, cursor: nextCursor })}`}>
            {t("schools.nextPage")}
          </a>
        </Button>
      )}
      <section className="mt-3 flex flex-col gap-1.5 rounded-2xl bg-muted p-5">
        <h2 className="text-xl leading-tight font-bold">{t("schools.missingTitle")}</h2>
        <p className="text-base">{t("schools.missing")}</p>
        <TextLink href="/suggest-school">{t("schoolSuggestion.title")}</TextLink>
      </section>
    </>
  );
}
