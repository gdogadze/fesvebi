import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PledgeStatus } from "@/features/pledge/components/pledge-status";
import { loadPledge } from "@/features/pledge/load-pledge";

interface PledgePageProps {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}

/** The address holds the token of the donor: not for search engines, nor for the pages it links to. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pledgeStatus");
  return { title: t("title"), robots: { index: false }, referrer: "no-referrer" };
}

export default async function PledgePage({ params, searchParams }: PledgePageProps) {
  const { code } = await params;
  const { t: token } = await searchParams;
  if (typeof token !== "string") notFound();
  const pledge = await loadPledge(code, token);
  if (!pledge) notFound();
  const query = new URLSearchParams({ t: token }).toString();
  return (
    <div className="max-w-160 text-[17px] leading-normal">
      <PledgeStatus pledge={pledge} statusUrl={`/pledges/${code}?${query}`} />
    </div>
  );
}
