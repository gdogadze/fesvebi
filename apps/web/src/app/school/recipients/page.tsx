import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SchoolRecipientsPanel } from "@/features/recipients/components/school-recipients-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("recipients");
  return { title: t("title") };
}

export default async function SchoolRecipientsPage() {
  const t = await getTranslations("recipients");
  return (
    <>
      <h1 className="text-[32px] leading-tight font-bold">{t("title")}</h1>
      <SchoolRecipientsPanel />
    </>
  );
}
