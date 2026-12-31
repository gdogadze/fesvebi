import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SchoolPledgesPanel } from "@/features/school-pledges/components/school-pledges-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("schoolPledges");
  return { title: t("title") };
}

export default async function SchoolPledgesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SchoolPledgesPanel roundId={id} />;
}
