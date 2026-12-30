"use client";

import { getOperatorSchoolsListQueryKey, operatorSchoolsList } from "@fesvebi/api-client";
import type { SchoolStatus } from "@fesvebi/shared/school";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ItemList } from "@/components/item-list";
import { useFormatDay } from "@/lib/format-day";

interface OperatorSchoolListProps {
  status: SchoolStatus;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The detail of the selected one. */
  children: ReactNode;
}

export function OperatorSchoolList({
  status,
  selectedId,
  onSelect,
  children,
}: OperatorSchoolListProps) {
  const t = useTranslations("operatorSchools");
  const formatDay = useFormatDay();
  return (
    <ItemList
      queryKey={getOperatorSchoolsListQueryKey({ status })}
      loadPage={(cursor, signal) => operatorSchoolsList({ status, cursor }, { signal })}
      texts={{
        label: t("title"),
        loading: t("listLoading"),
        failed: t("listFailed"),
        empty: t("empty"),
        choose: t("choose"),
      }}
      describe={({ name, municipality, createdAt, hasUnverifiedRecipient }) => ({
        title: name,
        details: t("addedTo", { municipality: municipality.nameKa, day: formatDay(createdAt) }),
        waiting: hasUnverifiedRecipient ? t("unverifiedRecipient") : undefined,
      })}
      selectedId={selectedId}
      onSelect={({ id }) => onSelect(id)}
    >
      {children}
    </ItemList>
  );
}
