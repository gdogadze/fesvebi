import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("school");
  return { title: t("title") };
}

export default async function SchoolPage() {
  const t = await getTranslations("school");
  return (
    <>
      <h1 className="text-[32px] leading-tight font-bold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("empty")}</p>
    </>
  );
}
