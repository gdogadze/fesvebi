"use client";

import {
  type ApplicationStatus,
  applicationStatusSchema,
} from "@fesvebi/shared/school-application";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ApplicationDetail } from "@/features/onboarding/components/application-detail";
import { ApplicationList } from "@/features/onboarding/components/application-list";
import { cn } from "@/lib/utils";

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
      <div role="group" aria-label={t("status")} className="flex flex-wrap gap-2">
        {applicationStatusSchema.options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === status}
            onClick={() => show(option)}
            className={cn(
              "min-h-11 rounded-full border-2 px-4.5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              option === status
                ? "border-foreground bg-foreground text-background"
                : "border-input hover:bg-muted",
            )}
          >
            {t(`statuses.${option}`)}
          </button>
        ))}
      </div>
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
