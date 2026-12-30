import { useTranslations } from "next-intl";
import type { SchoolSearch } from "../school-search";
import { TextLink } from "@/components/text-link";

export function NoSchools({ search: { q, municipalityId } }: { search: SchoolSearch }) {
  const t = useTranslations("schools");
  const [title, hint] = q
    ? [t("noName"), t("noNameHint")]
    : municipalityId
      ? [t("noMunicipality"), t("noMunicipalityHint")]
      : [t("noSchools")];
  return (
    <div className="flex flex-col items-start gap-2.5">
      <svg aria-hidden="true" width="120" height="44" viewBox="0 0 120 44" fill="none">
        <path d="M5 0V12C5 28 16 32 30 32H48" strokeWidth="8" className="stroke-primary" />
        <path
          d="M58 32H104"
          strokeWidth="4"
          strokeDasharray="2 9"
          strokeLinecap="round"
          className="stroke-input"
        />
      </svg>
      <h2 className="text-[19px] font-bold">{title}</h2>
      {hint && <p>{hint}</p>}
      <TextLink href="/suggest-school">{t("suggest")}</TextLink>
    </div>
  );
}
