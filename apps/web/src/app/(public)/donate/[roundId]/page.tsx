import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DonatePanel } from "@/features/pledge/components/donate-panel";
import { loadRound } from "@/features/rounds/load-round";

interface DonatePageProps {
  params: Promise<{ roundId: string }>;
}

/** Kept like the page of the round: made on the first visit, until the tag of the round expires. */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("donate");
  return { title: t("title") };
}

export default async function DonatePage({ params }: DonatePageProps) {
  const round = await loadRound((await params).roundId);
  if (!round) notFound();
  return (
    <div className="flex max-w-160 flex-col gap-4.5 text-[17px] leading-normal">
      <DonatePanel round={round} />
    </div>
  );
}
