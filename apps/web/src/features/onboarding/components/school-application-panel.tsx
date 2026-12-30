"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { SchoolApplicationForm } from "@/features/onboarding/components/school-application-form";

const HEADING = "text-4xl leading-[1.15] font-bold tracking-[-0.01em] outline-none";

export function SchoolApplicationPanel() {
  const t = useTranslations("schoolApplication");
  const [sentFrom, setSentFrom] = useState<string | null>(null);

  if (sentFrom) {
    return (
      <>
        <h1 ref={focusOnMount} tabIndex={-1} className={HEADING}>
          {t("sentTitle")}
        </h1>
        <p>{t("sent")}</p>
        <Note>{t("sentNote", { email: sentFrom })}</Note>
      </>
    );
  }
  return (
    <>
      <h1 className={HEADING}>{t("title")}</h1>
      <p>{t("intro")}</p>
      <SchoolApplicationForm onSent={setSentFrom} />
    </>
  );
}

/** The form is gone together with the focused button, so the new heading takes the focus. */
function focusOnMount(heading: HTMLElement | null) {
  heading?.focus();
}
