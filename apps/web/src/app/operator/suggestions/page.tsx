import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SuggestionPanel } from "@/features/onboarding/components/suggestion-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("suggestions");
  return { title: t("title") };
}

export default async function OperatorSuggestionsPage() {
  const t = await getTranslations("suggestions");
  return (
    <>
      <h1 className="text-[32px] leading-tight font-bold">{t("title")}</h1>
      <SuggestionPanel />
    </>
  );
}
