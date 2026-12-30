import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OperatorSchoolPanel } from "@/features/operator-schools/components/operator-school-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("operatorSchools");
  return { title: t("title") };
}

export default async function OperatorSchoolsPage() {
  const t = await getTranslations("operatorSchools");
  return (
    <>
      <h1 className="text-[32px] leading-tight font-bold">{t("title")}</h1>
      <OperatorSchoolPanel />
    </>
  );
}
