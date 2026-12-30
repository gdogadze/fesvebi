"use client";

import { useSchoolProfileFind } from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { Note } from "@/components/note";

/** Tells the members of a suspended school why they cannot change anything. */
export function SuspensionNote() {
  const t = useTranslations("school");
  const { data } = useSchoolProfileFind();
  return (
    <div aria-live="polite" className="empty:sr-only">
      {data?.status === "SUSPENDED" && <Note variant="warning">{t("suspended")}</Note>}
    </div>
  );
}
