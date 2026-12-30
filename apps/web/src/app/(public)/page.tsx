import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Hero } from "@/features/home/components/hero";
import { MoneyPath } from "@/features/home/components/money-path";
import { SchoolLinks } from "@/features/home/components/school-links";
import { FirstSchools } from "@/features/schools/components/first-schools";
import { loadFirstSchools } from "@/features/schools/load-schools";

/** In seconds. A visit after that time refreshes the schools, for example without a suspended one. */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return { title: t("title"), description: t("intro") };
}

export default async function HomePage() {
  const schools = await loadFirstSchools();
  const hasSchools = schools.length > 0;
  return (
    <div className="max-w-160 pt-2 xl:max-w-none xl:pt-4">
      <div className="xl:grid xl:grid-cols-[540px_minmax(0,1fr)] xl:gap-x-20">
        <Hero />
        <MoneyPath leadsToSchools={hasSchools} />
      </div>
      {hasSchools && <FirstSchools schools={schools} />}
      <SchoolLinks hasSchools={hasSchools} />
    </div>
  );
}
