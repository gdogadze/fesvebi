"use client";

import { getOperatorApplicationsListQueryKey, operatorApplicationsList } from "@fesvebi/api-client";
import type { ApplicationStatus } from "@fesvebi/shared/school-application";
import { useTranslations } from "next-intl";
import { ItemList } from "@/components/item-list";
import { useFormatDay } from "@/lib/format-day";

interface ApplicationListProps {
  status: ApplicationStatus;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function ApplicationList({ status, selectedId, onSelect }: ApplicationListProps) {
  const t = useTranslations("applicationReview");
  const formatDay = useFormatDay();
  return (
    <ItemList
      queryKey={getOperatorApplicationsListQueryKey({ status })}
      loadPage={(cursor, signal) => operatorApplicationsList({ status, cursor }, { signal })}
      texts={{
        label: t("list"),
        loading: t("listLoading"),
        failed: t("listFailed"),
        empty: t("empty"),
      }}
      describe={({ schoolName, municipality, createdAt }) => ({
        title: schoolName,
        details: t("sentFrom", { municipality: municipality.nameKa, day: formatDay(createdAt) }),
      })}
      selectedId={selectedId}
      onSelect={({ id }) => onSelect(id)}
    />
  );
}
