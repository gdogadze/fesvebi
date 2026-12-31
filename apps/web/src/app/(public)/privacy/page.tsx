import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Note } from "@/components/note";
import { TextPage } from "@/features/static-pages/components/text-page";

const SECTIONS = [
  "account",
  "donation",
  "suggestion",
  "application",
  "staff",
  "children",
  "bank",
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return { title: t("title"), description: t("description") };
}

export default async function PrivacyPage() {
  const t = await getTranslations();
  return (
    <TextPage
      title={t("privacy.heading")}
      sections={SECTIONS.map((section) => ({
        title: t(`privacy.sections.${section}.title`),
        text: t(`privacy.sections.${section}.text`),
      }))}
    >
      <Note variant="warning">{t("legal.temporary")}</Note>
    </TextPage>
  );
}
