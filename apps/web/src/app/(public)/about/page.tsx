import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TextPage } from "@/features/static-pages/components/text-page";

const SECTIONS = ["money", "report", "selection", "children"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("about");
  return { title: t("title"), description: t("description") };
}

export default async function AboutPage() {
  const t = await getTranslations();
  return (
    <TextPage
      title={t("about.title")}
      sections={SECTIONS.map((section) => ({
        title: t(`about.sections.${section}.title`),
        text: t(`about.sections.${section}.text`),
      }))}
    >
      <p>{t("about.intro")}</p>
      <p>{t("legal.noRound")}</p>
    </TextPage>
  );
}
