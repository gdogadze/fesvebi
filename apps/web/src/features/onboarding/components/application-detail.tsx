"use client";

import {
  type ApplicationDetailDtoOutput,
  getOperatorApplicationsDetailQueryKey,
  getOperatorApplicationsListQueryKey,
  useOperatorApplicationsApprove,
  useOperatorApplicationsDetail,
  useOperatorApplicationsReject,
} from "@fesvebi/api-client";
import { APPLICATION_ALREADY_REVIEWED } from "@fesvebi/shared/school-application";
import { useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
import { LoadFailure } from "@/components/load-failure";
import { Note } from "@/components/note";
import { ApplicationReviewForm } from "@/features/onboarding/components/application-review-form";
import { apiErrorCode, useApiErrorText } from "@/lib/api-error";
import { useFormatDay } from "@/lib/format-day";

/** The link to the letter works for 5 minutes, so an open application gets a new one before that. */
const LETTER_REFRESH_MS = 4 * 60 * 1_000;

export function ApplicationDetail({ id }: { id: string }) {
  const t = useTranslations("applicationReview");
  const apiErrorText = useApiErrorText();
  const { data, error, refetch } = useOperatorApplicationsDetail(id, {
    query: {
      staleTime: LETTER_REFRESH_MS,
      refetchInterval: LETTER_REFRESH_MS,
      // A kept copy would show a link that no longer works.
      gcTime: 0,
    },
  });

  if (data) return <Application application={data} />;
  if (error) {
    return (
      <LoadFailure message={apiErrorText(error, t("loadFailed"))} retry={() => void refetch()} />
    );
  }
  return <p role="status">{t("loading")}</p>;
}

function Application({ application }: { application: ApplicationDetailDtoOutput }) {
  const { id, status, schoolName, municipality, contactPhone, letterUrl } = application;
  const t = useTranslations("applicationReview");
  const apiErrorText = useApiErrorText();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const queryClient = useQueryClient();

  // The operator has just chosen this application. On a phone it is below the list.
  useEffect(() => headingRef.current?.focus(), []);

  /** The buttons stay disabled until the result is on the page. */
  async function showResult() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getOperatorApplicationsDetailQueryKey(id) }),
      queryClient.invalidateQueries({ queryKey: getOperatorApplicationsListQueryKey() }),
    ]);
    // The form is gone together with the focused button.
    headingRef.current?.focus();
  }
  const mutation = {
    onSuccess: showResult,
    onError: async (error: unknown) => {
      if (apiErrorCode(error) === APPLICATION_ALREADY_REVIEWED) await showResult();
    },
  };
  const approval = useOperatorApplicationsApprove({ mutation });
  const rejection = useOperatorApplicationsReject({ mutation });
  const failure = approval.error ?? rejection.error;

  function approve() {
    rejection.reset();
    approval.mutate({ id });
  }

  function reject(reviewNote: string) {
    approval.reset();
    rejection.mutate({ id, data: { reviewNote } });
  }

  return (
    <article className="@container flex flex-col gap-5 rounded-2xl border bg-card p-5 wrap-anywhere sm:p-7">
      <h2 ref={headingRef} tabIndex={-1} className="text-2xl leading-tight font-bold outline-none">
        {schoolName}
      </h2>
      <div>
        <dl>
          <Row name={t("registryCode")}>{application.registryCode}</Row>
          <Row name={t("municipality")}>{municipality.nameKa}</Row>
          <Row name={t("contactName")}>{application.contactName}</Row>
          <Row name={t("contactEmail")}>{application.contactEmail}</Row>
          {contactPhone && <Row name={t("contactPhone")}>{contactPhone}</Row>}
          <Row name={t("letter")}>
            <a
              href={letterUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded font-semibold text-primary underline outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {t("viewLetter")}
            </a>
          </Row>
        </dl>
        <div aria-live="polite">
          {failure !== null && (
            <div className="pt-5">
              <Note variant="warning">{apiErrorText(failure, t("failed"))}</Note>
            </div>
          )}
          {status !== "SUBMITTED" && <Decision application={application} />}
        </div>
      </div>
      {status === "SUBMITTED" && (
        <ApplicationReviewForm
          isPending={approval.isPending || rejection.isPending}
          onApprove={approve}
          onReject={reject}
        />
      )}
    </article>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-5 border-t py-3.25 @lg:grid-cols-[210px_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Decision({ application }: { application: ApplicationDetailDtoOutput }) {
  const { status, reviewedAt, reviewNote } = application;
  const t = useTranslations("applicationReview");
  const formatDay = useFormatDay();
  const day = reviewedAt ? formatDay(reviewedAt) : "";
  return (
    <div className="flex flex-col gap-3 pt-5">
      {status === "APPROVED" ? (
        <p className="flex items-center gap-2 font-semibold">
          <Check aria-hidden="true" className="size-5 shrink-0 text-confirmed" />
          {t("approved", { day })}
        </p>
      ) : (
        <p className="flex items-center gap-2 font-semibold">
          <X aria-hidden="true" className="size-5 shrink-0 text-destructive" />
          {t("rejected", { day })}
        </p>
      )}
      {reviewNote && (
        <div>
          <p className="text-muted-foreground">{t("note")}</p>
          <p className="whitespace-pre-wrap">{reviewNote}</p>
        </div>
      )}
    </div>
  );
}
