import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SchoolRoundPanel } from "@/features/rounds/components/school-round-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("rounds");
  return { title: t("roundTitle") };
}

export default async function SchoolRoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SchoolRoundPanel id={id} />;
}
