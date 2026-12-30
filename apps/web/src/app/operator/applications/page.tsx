import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ApplicationReviewPanel } from "@/features/onboarding/components/application-review-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("applicationReview");
  return { title: t("title") };
}

export default async function OperatorApplicationsPage() {
  const t = await getTranslations("applicationReview");
  return (
    <>
      <h1 className="text-[32px] leading-tight font-bold">{t("title")}</h1>
      <ApplicationReviewPanel />
    </>
  );
}
