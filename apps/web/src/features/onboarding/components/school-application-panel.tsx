"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { PageTitle } from "@/components/page-title";
import { SchoolApplicationForm } from "@/features/onboarding/components/school-application-form";

export function SchoolApplicationPanel() {
  const t = useTranslations("schoolApplication");
  const [sentFrom, setSentFrom] = useState<string | null>(null);

  if (sentFrom) {
    return (
      <>
        <PageTitle key="sent" takesFocus>
          {t("sentTitle")}
        </PageTitle>
        <p>{t("sent")}</p>
        <Note>{t("sentNote", { email: sentFrom })}</Note>
      </>
    );
  }
  return (
    <>
      <PageTitle>{t("title")}</PageTitle>
      <p>{t("intro")}</p>
      <SchoolApplicationForm onSent={setSentFrom} />
    </>
  );
}
