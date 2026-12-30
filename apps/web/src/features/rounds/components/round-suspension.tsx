import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Note } from "@/components/note";
import { QuestionDialog } from "@/components/question-dialog";
import { TextareaField } from "@/components/textarea-field";
import { Button } from "@/components/ui/button";
import { roundTransitionSchema } from "@fesvebi/shared/rounds/transitions";

const MAX_LENGTH = roundTransitionSchema.shape.reason.unwrap().maxLength ?? undefined;

/** The button that suspends a round, with the dialog that asks for the public reason. */
export function RoundSuspension({ onConfirm }: { onConfirm: (reason: string) => Promise<void> }) {
  const t = useTranslations("rounds.transitions.SUSPENDED");
  const [reason, setReason] = useState("");
  const [isMissing, setIsMissing] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  function checkReason(): boolean {
    const isGiven = reason.trim() !== "";
    setIsMissing(!isGiven);
    if (!isGiven) fieldRef.current?.focus();
    return isGiven;
  }

  return (
    <QuestionDialog
      trigger={
        <Button variant="destructive" size="sm">
          {t("action")}
        </Button>
      }
      title={t("title")}
      text={t("text")}
      action={{ label: t("action"), pending: t("pending"), variant: "destructive" }}
      failed={t("failed")}
      isReady={checkReason}
      onConfirm={() => onConfirm(reason)}
    >
      <Note variant="warning">{t("reasonIsPublic")}</Note>
      <TextareaField
        ref={fieldRef}
        id="reason"
        label={t("reason")}
        error={isMissing ? t("reasonMissing") : undefined}
        maxLength={MAX_LENGTH}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          setIsMissing(false);
        }}
      />
    </QuestionDialog>
  );
}
