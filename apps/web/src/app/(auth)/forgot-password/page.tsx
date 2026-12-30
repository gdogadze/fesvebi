import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { toCallbackPath } from "@/features/auth/callback-path";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("forgotPassword");
  return { title: t("title") };
}

interface ForgotPasswordPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const t = await getTranslations("forgotPassword");
  const { callbackURL } = await searchParams;
  return (
    <div className="flex max-w-160 flex-col gap-4.5 text-[17px]">
      <PageTitle>{t("title")}</PageTitle>
      <ForgotPasswordForm callbackPath={toCallbackPath(callbackURL)} />
    </div>
  );
}
