import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TextPage } from "@/features/static-pages/components/text-page";

const SECTIONS = ["money", "report", "selection", "children"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("about");
  return { title: t("title"), description: t("description") };
}

export default async function AboutPage() {
  const t = await getTranslations("about");
  return (
    <TextPage
      title={t("title")}
      sections={SECTIONS.map((section) => ({
        title: t(`sections.${section}.title`),
        text: t(`sections.${section}.text`),
      }))}
    >
      <p>{t("intro")}</p>
    </TextPage>
  );
}
