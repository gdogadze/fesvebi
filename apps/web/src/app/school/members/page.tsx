import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SchoolMembersPanel } from "@/features/school/components/school-members-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("schoolMembers");
  return { title: t("title") };
}

export default async function SchoolMembersPage() {
  const t = await getTranslations("schoolMembers");
  return (
    <>
      <h1 className="text-[32px] leading-tight font-bold">{t("title")}</h1>
      <SchoolMembersPanel />
    </>
  );
}
