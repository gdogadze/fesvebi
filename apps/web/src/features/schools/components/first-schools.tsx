import type { SchoolListItem } from "@fesvebi/shared/school-search";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SchoolLogo } from "./school-logo";
import { TextLink } from "@/components/text-link";

/** The schools on the home page. Without schools there is nothing to choose, so it is empty. */
export function FirstSchools({ schools }: { schools: SchoolListItem[] }) {
  const t = useTranslations("schools");
  if (schools.length === 0) return null;
  return (
    <section aria-labelledby="first-schools" className="flex flex-col text-[17px]">
      <h2
        id="first-schools"
        className="mb-5 text-3xl leading-[1.2] font-bold lg:mb-10 lg:text-5xl lg:leading-[1.15]"
      >
        {t("chooseTitle")}
      </h2>
      <ul className="grid gap-3 lg:grid-cols-3 lg:gap-5">
        {schools.map(({ slug, name, municipality, logoUrl }) => (
          <li key={slug}>
            <Link
              href={`/schools/${slug}`}
              className="flex h-full items-center gap-4.5 rounded-2xl border bg-card p-4.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:p-6.5"
            >
              <SchoolLogo url={logoUrl} className="hidden size-16 lg:flex" />
              <span className="min-w-0 wrap-anywhere">
                <strong className="block text-[19px] leading-[1.35] font-bold lg:text-[21px]">
                  {name}
                </strong>
                <span className="text-base text-muted-foreground lg:text-[17px]">
                  {municipality.nameKa}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="lg:pt-7">
        <TextLink href="/schools">{t("all")}</TextLink>
      </div>
    </section>
  );
}
