import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { OPERATOR_PATH, toCallbackPath } from "@/features/auth/callback-path";
import { TwoFactorPanel } from "@/features/auth/components/two-factor-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("twoFactor");
  return { title: t("title") };
}

interface TwoFactorPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TwoFactorPage({ searchParams }: TwoFactorPageProps) {
  const t = await getTranslations("twoFactor");
  const { callbackURL } = await searchParams;
  return (
    <div className="flex max-w-160 flex-col gap-4.5 text-[17px]">
      <PageTitle>{t("title")}</PageTitle>
      <TwoFactorPanel callbackPath={toCallbackPath(callbackURL, OPERATOR_PATH)} />
    </div>
  );
}
