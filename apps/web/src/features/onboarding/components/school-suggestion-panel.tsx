"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { PageTitle } from "@/components/page-title";
import { SchoolSuggestionForm } from "@/features/onboarding/components/school-suggestion-form";

export function SchoolSuggestionPanel() {
  const t = useTranslations("schoolSuggestion");
  const [isSent, setIsSent] = useState(false);

  if (isSent) {
    return (
      <>
        <PageTitle key="sent" takesFocus>
          {t("sentTitle")}
        </PageTitle>
        <p>{t("sent")}</p>
      </>
    );
  }
  return (
    <>
      <PageTitle>{t("title")}</PageTitle>
      <p>{t("intro")}</p>
      <SchoolSuggestionForm onSent={() => setIsSent(true)} />
    </>
  );
}
