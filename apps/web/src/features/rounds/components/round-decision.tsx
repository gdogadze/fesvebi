import { operatorRoundsTransition, type SchoolRoundDto } from "@fesvebi/api-client";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { allowedTransitions, canResume, isPublicStatus } from "@fesvebi/shared/rounds/transitions";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { TextareaField } from "@/components/textarea-field";
import { RoundStop } from "@/features/rounds/components/round-stop";
import { useTransitionErrorText } from "@/features/rounds/transition-error";
import { useReason } from "@/features/rounds/use-reason";

interface RoundDecisionProps {
  round: Pick<SchoolRoundDto, "id" | "status" | "statusBeforeSuspend">;
  /** The caller shows the changed round with a new instance, which has no open dialog. */
  onChanged: (round: SchoolRoundDto) => void;
}

/** What the operator may do with the round now. Closing it comes with the final report. */
export function RoundDecision({ round, onChanged }: RoundDecisionProps) {
  const { id, status, statusBeforeSuspend } = round;
  const t = useTranslations("operatorRounds");
  const tStatuses = useTranslations("rounds.statuses");
  const errorText = useTransitionErrorText();
  const { reason, isMissing, checkReason, fieldRef, field } = useReason();
  const [pending, setPending] = useState<"approval" | "return" | "resumption" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const targets = allowedTransitions(status, "OPERATOR")
    .map(({ to }) => to)
    .filter((to) => to !== "CLOSED");
  if (targets.length === 0) return null;
  const resumesTo =
    statusBeforeSuspend && canResume(round, statusBeforeSuspend, "OPERATOR")
      ? statusBeforeSuspend
      : null;

  async function move(to: RoundStatus, text?: string) {
    onChanged(await operatorRoundsTransition(id, { to, reason: text }));
  }

  async function moveAtOnce(action: NonNullable<typeof pending>, to: RoundStatus, text?: string) {
    setPending(action);
    setFailure(null);
    try {
      await move(to, text);
    } catch (error) {
      setFailure(errorText(error, t(`${action}.failed`)));
      setPending(null);
    }
  }

  const label = (action: NonNullable<typeof pending>) =>
    t(pending === action ? `${action}.pending` : `${action}.action`);

  return (
    <section
      aria-labelledby="decision-title"
      className="flex flex-col gap-3.5 rounded-2xl border bg-card p-6"
    >
      <h2 id="decision-title" className="text-[19px] leading-tight font-bold">
        {t("decision")}
      </h2>
      {targets.includes("READY") && (
        <>
          <ActionButton
            isBlocked={pending !== null}
            onClick={() => void moveAtOnce("approval", "READY")}
          >
            {label("approval")}
          </ActionButton>
          <p className="text-[15px] text-muted-foreground">{t("approval.hint")}</p>
          <hr className="my-1.5" />
        </>
      )}
      {resumesTo && (
        <>
          <ActionButton
            isBlocked={pending !== null}
            onClick={() => void moveAtOnce("resumption", resumesTo)}
          >
            {label("resumption")}
          </ActionButton>
          <p className="text-[15px] text-muted-foreground">
            {t("resumption.hint", { status: tStatuses(resumesTo) })}
          </p>
          <hr className="my-1.5" />
        </>
      )}
      {targets.includes("DRAFT") && (
        <>
          <TextareaField
            ref={fieldRef}
            id="review-note"
            label={t("note")}
            hint={t("noteHint")}
            error={isMissing ? t("noteMissing") : undefined}
            {...field}
          />
          <ActionButton
            variant="outline"
            isBlocked={pending !== null}
            onClick={() => {
              if (checkReason()) void moveAtOnce("return", "DRAFT", reason);
            }}
          >
            {label("return")}
          </ActionButton>
        </>
      )}
      {targets.includes("SUSPENDED") && (
        <RoundStop
          to="SUSPENDED"
          isBlocked={pending !== null}
          onConfirm={(text) => move("SUSPENDED", text)}
        />
      )}
      {targets.includes("CANCELLED") && (
        <RoundStop
          to="CANCELLED"
          isBlocked={pending !== null}
          publishesTerms={!isPublicStatus(status)}
          onConfirm={(text) => move("CANCELLED", text)}
        />
      )}
      <div aria-live="polite" className="empty:sr-only">
        {failure && <Note variant="warning">{failure}</Note>}
      </div>
    </section>
  );
}
