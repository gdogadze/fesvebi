"use client";

import { getOperatorApplicationsListQueryKey, operatorApplicationsList } from "@fesvebi/api-client";
import type { ApplicationStatus } from "@fesvebi/shared/school-application";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ItemList } from "@/components/item-list";
import { useFormatDay } from "@/lib/format-day";

interface ApplicationListProps {
  status: ApplicationStatus;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The detail of the selected one. */
  children: ReactNode;
}

export function ApplicationList({ status, selectedId, onSelect, children }: ApplicationListProps) {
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
        choose: t("choose"),
      }}
      describe={({ schoolName, municipality, createdAt }) => ({
        title: schoolName,
        details: t("sentFrom", { municipality: municipality.nameKa, day: formatDay(createdAt) }),
      })}
      selectedId={selectedId}
      onSelect={({ id }) => onSelect(id)}
    >
      {children}
    </ItemList>
  );
}
