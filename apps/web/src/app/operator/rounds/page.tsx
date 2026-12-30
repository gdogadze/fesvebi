import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OperatorRoundPanel } from "@/features/rounds/components/operator-round-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("rounds");
  return { title: t("title") };
}

export default function OperatorRoundsPage() {
  return <OperatorRoundPanel />;
}
