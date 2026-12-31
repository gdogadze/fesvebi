import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { MyDonations } from "@/features/pledge/components/my-donations";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myDonations");
  return { title: t("title") };
}

export default async function MyDonationsPage() {
  const t = await getTranslations("myDonations");
  return (
    <div className="flex max-w-160 flex-col gap-6 text-[17px] leading-normal">
      <PageTitle>{t("title")}</PageTitle>
      <MyDonations />
    </div>
  );
}
