"use client";

import {
  type ApplicationStatus,
  applicationStatusSchema,
} from "@fesvebi/shared/school-application";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { StatusFilter } from "@/components/status-filter";
import { ApplicationDetail } from "@/features/onboarding/components/application-detail";
import { ApplicationList } from "@/features/onboarding/components/application-list";

/** The applications of schools, and next to the list the chosen one with the decision about it. */
export function ApplicationReviewPanel() {
  const t = useTranslations("applicationReview");
  const [status, setStatus] = useState<ApplicationStatus>("SUBMITTED");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  function show(nextStatus: ApplicationStatus) {
    setStatus(nextStatus);
    setSelectedId(null);
  }

  return (
    <>
      <StatusFilter
        label={t("status")}
        options={applicationStatusSchema.options.map((value) => ({
          value,
          label: t(`statuses.${value}`),
        }))}
        selected={status}
        onSelect={show}
      />
      <div className="grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        <ApplicationList
          key={status}
          status={status}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
        {/* Not chosen for the operator: every opened application is a recorded view of its letter. */}
        {selectedId ? (
          <ApplicationDetail key={selectedId} id={selectedId} />
        ) : (
          <p className="text-muted-foreground max-lg:hidden">{t("choose")}</p>
        )}
      </div>
    </>
  );
}
