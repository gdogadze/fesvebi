import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { toCallbackPath } from "@/features/auth/callback-path";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("resetPassword");
  return { title: t("title"), referrer: "no-referrer" };
}

interface ResetPasswordPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const t = await getTranslations("resetPassword");
  const { callbackURL, token } = await searchParams;
  return (
    <div className="flex max-w-160 flex-col gap-4.5 text-[17px]">
      <PageTitle>{t("title")}</PageTitle>
      <ResetPasswordForm
        token={typeof token === "string" ? token : undefined}
        callbackPath={toCallbackPath(callbackURL)}
      />
    </div>
  );
}
