import { getTranslations } from "next-intl/server";
import { FirstSchools } from "@/features/schools/components/first-schools";
import { loadFirstSchools } from "@/features/schools/load-schools";

/** In seconds. A visit after that time refreshes the schools, for example without a suspended one. */
export const revalidate = 60;

export default async function HomePage() {
  const [t, schools] = await Promise.all([getTranslations(), loadFirstSchools()]);
  return (
    <div className="flex flex-col gap-10">
      <div className="max-w-2xl space-y-4">
        <h1 className="text-3xl font-bold text-balance sm:text-4xl">{t("home.title")}</h1>
        <p className="text-lg text-muted-foreground">{t("site.description")}</p>
      </div>
      <FirstSchools schools={schools} />
    </div>
  );
}
