import { useTranslations } from "next-intl";
import { TextLink } from "@/components/text-link";

/** For a visitor whose school is not in the list above. One row on a desktop. */
export function SchoolLinks({ hasSchools }: { hasSchools: boolean }) {
  const t = useTranslations();
  return (
    <div className="flex flex-col text-[17px] xl:flex-row xl:flex-wrap xl:gap-x-12 xl:pt-7">
      {hasSchools && (
        <div className="pl-16 xl:pl-0">
          <TextLink href="/schools">{t("schools.all")}</TextLink>
        </div>
      )}
      <div className="mt-9 flex flex-col gap-1 border-t-2 border-foreground pt-6 xl:contents">
        <p className="xl:hidden">{t("home.missingSchool")}</p>
        <TextLink href="/suggest-school">{t("schoolSuggestion.title")}</TextLink>
        <p className="mt-2 xl:hidden">{t("home.representSchool")}</p>
        <TextLink href="/schools/apply">
          <span className="xl:hidden">{t("home.apply")}</span>
          <span className="hidden xl:inline">{t("schoolApplication.title")}</span>
        </TextLink>
      </div>
    </div>
  );
}
