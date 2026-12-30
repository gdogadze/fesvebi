import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SchoolRoundsPanel } from "@/features/rounds/components/school-rounds-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("rounds");
  return { title: t("title") };
}

/** The panel has the title, because the form of a round has another one. */
export default function SchoolRoundsPage() {
  return <SchoolRoundsPanel />;
}
