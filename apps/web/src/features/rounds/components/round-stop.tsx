import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { QuestionDialog } from "@/components/question-dialog";
import { TextareaField } from "@/components/textarea-field";
import { useReason } from "@/features/rounds/use-reason";

interface RoundStopProps {
  to: "SUSPENDED" | "CANCELLED";
  size?: ComponentProps<typeof ActionButton>["size"];
  /** While another change of the round is being saved. */
  isBlocked: boolean;
  /** The round was not public before, so its terms become public together with the reason. */
  publishesTerms?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}

/** The button that suspends or cancels a round, with the dialog that asks for the public reason. */
export function RoundStop({
  to,
  size,
  isBlocked,
  publishesTerms = false,
  onConfirm,
}: RoundStopProps) {
  const t = useTranslations("rounds.transitions");
  const { reason, isMissing, checkReason, forgetMissing, fieldRef, field } = useReason();

  return (
    <QuestionDialog
      trigger={
        <ActionButton variant="destructive" size={size} isBlocked={isBlocked}>
          {t(`${to}.action`)}
        </ActionButton>
      }
      title={t(`${to}.title`)}
      text={t(`${to}.text`)}
      action={{ label: t(`${to}.action`), pending: t(`${to}.pending`), variant: "destructive" }}
      failed={t(`${to}.failed`)}
      onOpen={forgetMissing}
      isReady={checkReason}
      onConfirm={() => onConfirm(reason)}
    >
      <div id="reason-notes" className="flex flex-col gap-3.5">
        {publishesTerms && <Note variant="warning">{t("termsBecomePublic")}</Note>}
        <Note variant="warning">{t("reasonIsPublic")}</Note>
      </div>
      <TextareaField
        ref={fieldRef}
        id="reason"
        label={t("reason")}
        aria-describedby="reason-notes"
        error={isMissing ? t(`${to}.reasonMissing`) : undefined}
        {...field}
      />
    </QuestionDialog>
  );
}
