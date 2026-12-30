import type { SchoolListItem } from "@fesvebi/shared/school-search";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SchoolLogo } from "./school-logo";
import { DesktopSchoolRoots, PhoneSchoolRoot } from "./school-roots";

/**
 * The schools on the home page, where the line of the money path ends: it has to be right above.
 * On a desktop the title stands next to the path, in the space under the introduction.
 */
export function FirstSchools({ schools }: { schools: SchoolListItem[] }) {
  const t = useTranslations("schools");
  return (
    <section aria-labelledby="first-schools" className="relative text-[17px]">
      <div className="relative pb-5 pl-16 xl:absolute xl:bottom-full xl:left-0 xl:w-135 xl:pb-1.5 xl:pl-0">
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-[17px] border-l-10 border-confirmed xl:hidden"
        />
        <h2
          id="first-schools"
          className="text-3xl leading-[1.2] font-bold xl:text-5xl xl:leading-[1.15]"
        >
          {t("chooseTitle")}
        </h2>
      </div>
      <DesktopSchoolRoots count={schools.length} />
      <ul className="xl:grid xl:grid-cols-3 xl:gap-5">
        {schools.map(({ slug, name, municipality, logoUrl }, index) => (
          <li key={slug} className="relative pb-3 pl-16 xl:p-0">
            <PhoneSchoolRoot index={index} isLast={index === schools.length - 1} />
            <Link
              href={`/schools/${slug}`}
              className="relative flex h-full items-center gap-4.5 rounded-2xl border bg-card p-4.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 xl:p-6.5"
            >
              <SchoolLogo url={logoUrl} className="hidden size-16 xl:flex" />
              <span className="min-w-0 wrap-anywhere">
                <strong className="block text-[19px] leading-[1.35] font-bold xl:text-[21px]">
                  {name}
                </strong>
                <span className="text-base text-muted-foreground xl:text-[17px]">
                  {municipality.nameKa}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
