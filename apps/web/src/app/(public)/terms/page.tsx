import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Note } from "@/components/note";
import { TextPage } from "@/features/static-pages/components/text-page";

const SECTIONS = ["money", "schools", "suggestions", "children"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("terms");
  return { title: t("title"), description: t("description") };
}

export default async function TermsPage() {
  const t = await getTranslations();
  return (
    <TextPage
      title={t("terms.title")}
      sections={SECTIONS.map((section) => ({
        title: t(`terms.sections.${section}.title`),
        text: t(`terms.sections.${section}.text`),
      }))}
    >
      <Note variant="warning">{t("legal.temporary")}</Note>
      <p>{t("legal.noRound")}</p>
    </TextPage>
  );
}
