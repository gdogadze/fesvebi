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
import { type ReactNode, useCallback, useRef, useSyncExternalStore } from "react";
import { ActionButton } from "@/components/action-button";
import { DetailRow, ItemDetail } from "@/components/item-detail";
import { LoadFailure } from "@/components/load-failure";
import { Note } from "@/components/note";
import { useSwappedFocus } from "@/components/use-swapped-focus";
import { ApplicationReviewForm } from "@/features/onboarding/components/application-review-form";
import { apiErrorCode, useApiErrorText } from "@/lib/api-error";
import { useFormatDay } from "@/lib/format-day";

/** The link to the letter works for 5 minutes, so an open application gets a new one before that. */
const LETTER_REFRESH_MS = 4 * 60 * 1_000;
/** From here on the link may stop working while it opens. */
const LETTER_LIFETIME_MS = 4.5 * 60 * 1_000;

export function ApplicationDetail({ id }: { id: string }) {
  const t = useTranslations("applicationReview");
  const { data, error, refetch, dataUpdatedAt, isFetching } = useOperatorApplicationsDetail(id, {
    query: {
      staleTime: LETTER_REFRESH_MS,
      refetchInterval: LETTER_REFRESH_MS,
      // A kept copy would show a link that no longer works.
      gcTime: 0,
    },
  });

  const reload = () => void refetch();
  if (data) {
    return (
      <Application
        application={data}
        letter={
          <Letter
            url={data.letterUrl}
            receivedAt={dataUpdatedAt}
            error={error}
            isRefreshing={isFetching}
            onRefresh={reload}
          />
        }
      />
    );
  }
  if (error) return <LoadFailure error={error} fallback={t("loadFailed")} retry={reload} />;
  return <p role="status">{t("loading")}</p>;
}

interface LetterProps {
  url: string;
  /** When the link came from the API. */
  receivedAt: number;
  /** Why the last try to get a new link failed. */
  error: unknown;
  isRefreshing: boolean;
  onRefresh: () => void;
}

/** The link to the letter, or a button that gets a new one while the old one may not work. */
function Letter({ url, receivedAt, error, isRefreshing, onRefresh }: LetterProps) {
  const t = useTranslations("applicationReview");
  const apiErrorText = useApiErrorText();
  const isExpired = useIsOlderThan(LETTER_LIFETIME_MS, receivedAt);
  const focusRef = useSwappedFocus();
  const failure =
    isExpired && !isRefreshing && error ? apiErrorText(error, t("refreshLetterFailed")) : null;

  const link = (
    <a
      ref={focusRef}
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center rounded font-semibold text-primary underline outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {t("viewLetter")}
    </a>
  );
  const refresh = (
    <ActionButton
      ref={focusRef}
      variant="outline"
      size="sm"
      isBlocked={isRefreshing}
      onClick={onRefresh}
    >
      {t(isRefreshing ? "refreshingLetter" : "refreshLetter")}
    </ActionButton>
  );
  return (
    <>
      {isExpired ? refresh : link}
      <p aria-live="polite" className="text-[15px] font-semibold text-destructive empty:sr-only">
        {failure}
      </p>
    </>
  );
}

/** Whether the time has passed. A hidden tab can miss the timer, so it looks again when shown. */
function useIsOlderThan(milliseconds: number, moment: number): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const timer = setTimeout(onChange, moment + milliseconds - Date.now());
      document.addEventListener("visibilitychange", onChange);
      return () => {
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", onChange);
      };
    },
    [milliseconds, moment],
  );
  return useSyncExternalStore(subscribe, () => Date.now() >= moment + milliseconds);
}

interface ApplicationProps {
  application: ApplicationDetailDtoOutput;
  letter: ReactNode;
}

function Application({ application, letter }: ApplicationProps) {
  const { id, status, schoolName, municipality, contactPhone } = application;
  const t = useTranslations("applicationReview");
  const apiErrorText = useApiErrorText();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const queryClient = useQueryClient();

  /** The buttons stay blocked until the result is on the page. */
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
  const error = approval.error ?? rejection.error;
  const failure = error === null ? null : apiErrorText(error, t("failed"));
  const isOpen = status === "SUBMITTED";

  function approve() {
    rejection.reset();
    approval.mutate({ id });
  }

  function reject(reviewNote: string) {
    approval.reset();
    rejection.mutate({ id, data: { reviewNote } });
  }

  return (
    <ItemDetail title={schoolName} titleRef={headingRef}>
      <div>
        <dl>
          <DetailRow name={t("registryCode")}>{application.registryCode}</DetailRow>
          <DetailRow name={t("municipality")}>{municipality.nameKa}</DetailRow>
          <DetailRow name={t("contactName")}>{application.contactName}</DetailRow>
          <DetailRow name={t("contactEmail")}>{application.contactEmail}</DetailRow>
          {contactPhone && <DetailRow name={t("contactPhone")}>{contactPhone}</DetailRow>}
          <DetailRow name={t("letter")}>{letter}</DetailRow>
        </dl>
        <div aria-live="polite">
          {/* Someone else has decided meanwhile. */}
          {!isOpen && failure && (
            <div className="pt-5">
              <Note variant="warning">{failure}</Note>
            </div>
          )}
          {!isOpen && <Decision application={application} />}
        </div>
      </div>
      {isOpen && (
        <ApplicationReviewForm
          pending={pendingDecision(approval.isPending, rejection.isPending)}
          failure={failure}
          onApprove={approve}
          onReject={reject}
        />
      )}
    </ItemDetail>
  );
}

function pendingDecision(isApproving: boolean, isRejecting: boolean) {
  if (isApproving) return "approve";
  return isRejecting ? "reject" : null;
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
