import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PublicRoundPage } from "@/features/rounds/components/public-round-page";
import { loadRound } from "@/features/rounds/load-round";

interface RoundPageProps {
  params: Promise<{ id: string }>;
}

/** No page at build time: each one is made on its first visit and kept until its tag expires. */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: RoundPageProps): Promise<Metadata> {
  const round = await loadRound((await params).id);
  // Here too, or the title would be empty: the page of `not-found.tsx` gives its own.
  if (!round) notFound();
  const t = await getTranslations("rounds");
  return { title: t("fullName", { program: round.program.title, number: round.number }) };
}

export default async function RoundPage({ params }: RoundPageProps) {
  const round = await loadRound((await params).id);
  if (!round) notFound();
  return <PublicRoundPage round={round} />;
}
