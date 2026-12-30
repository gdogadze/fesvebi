import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { toCallbackPath } from "@/features/auth/callback-path";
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
      <h1 className="text-4xl leading-[1.15] font-bold tracking-[-0.01em]">{t("title")}</h1>
      <TwoFactorPanel callbackPath={toCallbackPath(callbackURL)} />
    </div>
  );
}
