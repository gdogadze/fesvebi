"use client";

import { type SchoolStatus, schoolStatusSchema } from "@fesvebi/shared/school";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { StatusFilter } from "@/components/status-filter";
import { OperatorSchoolDetail } from "@/features/operator-schools/components/operator-school-detail";
import { OperatorSchoolList } from "@/features/operator-schools/components/operator-school-list";

/** All schools, and next to the list the chosen one with everything the operator can change. */
export function OperatorSchoolPanel() {
  const t = useTranslations("operatorSchools");
  const [status, setStatus] = useState<SchoolStatus>("ACTIVE");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  function show(nextStatus: SchoolStatus) {
    setStatus(nextStatus);
    setSelectedId(null);
  }

  return (
    <>
      <StatusFilter
        label={t("status")}
        options={schoolStatusSchema.options.map((value) => ({
          value,
          label: t(`statuses.${value}`),
        }))}
        selected={status}
        onSelect={show}
      />
      <OperatorSchoolList status={status} selectedId={selectedId} onSelect={setSelectedId}>
        {selectedId && <OperatorSchoolDetail key={selectedId} id={selectedId} />}
      </OperatorSchoolList>
    </>
  );
}
