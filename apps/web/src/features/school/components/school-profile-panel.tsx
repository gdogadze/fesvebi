"use client";

import { getSchoolProfileFindQueryKey, useSchoolProfileFind } from "@fesvebi/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { LoadFailure } from "@/components/load-failure";
import { SchoolProfileForm } from "@/features/school/components/school-profile-form";

/** Loads the profile of the active school for its form. */
export function SchoolProfilePanel() {
  const t = useTranslations("schoolProfile");
  const queryClient = useQueryClient();
  const { data, error, refetch } = useSchoolProfileFind();

  if (data) {
    return (
      <SchoolProfileForm
        profile={data}
        onSaved={(saved) => queryClient.setQueryData(getSchoolProfileFindQueryKey(), saved)}
      />
    );
  }
  if (error) {
    return <LoadFailure error={error} fallback={t("loadFailed")} retry={() => void refetch()} />;
  }
  return <p role="status">{t("loading")}</p>;
}
