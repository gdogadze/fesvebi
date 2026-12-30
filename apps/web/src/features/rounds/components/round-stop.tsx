import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { Note } from "@/components/note";
import { QuestionDialog } from "@/components/question-dialog";
import { TextareaField } from "@/components/textarea-field";
import { Button } from "@/components/ui/button";
import { useReason } from "@/features/rounds/use-reason";

interface RoundStopProps {
  to: "SUSPENDED" | "CANCELLED";
  size?: ComponentProps<typeof Button>["size"];
  onConfirm: (reason: string) => Promise<void>;
}

/** The button that suspends or cancels a round, with the dialog that asks for the public reason. */
export function RoundStop({ to, size, onConfirm }: RoundStopProps) {
  const t = useTranslations("rounds.transitions");
  const { reason, isMissing, checkReason, fieldRef, field } = useReason();

  return (
    <QuestionDialog
      trigger={
        <Button variant="destructive" size={size}>
          {t(`${to}.action`)}
        </Button>
      }
      title={t(`${to}.title`)}
      text={t(`${to}.text`)}
      action={{ label: t(`${to}.action`), pending: t(`${to}.pending`), variant: "destructive" }}
      failed={t(`${to}.failed`)}
      isReady={checkReason}
      onConfirm={() => onConfirm(reason)}
    >
      <Note variant="warning">{t("reasonIsPublic")}</Note>
      <TextareaField
        ref={fieldRef}
        id="reason"
        label={t("reason")}
        error={isMissing ? t(`${to}.reasonMissing`) : undefined}
        {...field}
      />
    </QuestionDialog>
  );
}
