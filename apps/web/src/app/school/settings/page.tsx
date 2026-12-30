import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SchoolProfilePanel } from "@/features/school/components/school-profile-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("schoolProfile");
  return { title: t("title") };
}

export default async function SchoolSettingsPage() {
  const t = await getTranslations("schoolProfile");
  return (
    <>
      <h1 className="text-[32px] leading-tight font-bold">{t("title")}</h1>
      <SchoolProfilePanel />
    </>
  );
}
