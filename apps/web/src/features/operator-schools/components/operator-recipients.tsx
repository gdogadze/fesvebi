"use client";

import { type RecipientDetailDtoOutput, useOperatorRecipientsVerify } from "@fesvebi/api-client";
import { formatIban } from "@fesvebi/shared/iban";
import { RECIPIENT_CHANGED } from "@fesvebi/shared/recipient";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Note } from "@/components/note";
import { QuestionDialog } from "@/components/question-dialog";
import { Button } from "@/components/ui/button";
import { RecipientDetails } from "@/features/recipients/components/recipient-details";
import { apiErrorCode, useApiErrorText } from "@/lib/api-error";

interface OperatorRecipientsProps {
  recipients: RecipientDetailDtoOutput[];
  onVerified: (recipient: RecipientDetailDtoOutput) => void;
  /** Loads the school again. */
  reload: () => Promise<{ isError: boolean }>;
}

/** The bank details of a school in full. The operator verifies them one by one. */
export function OperatorRecipients({ recipients, onVerified, reload }: OperatorRecipientsProps) {
  const t = useTranslations("operatorSchools");
  const apiErrorText = useApiErrorText();
  const verification = useOperatorRecipientsVerify();
  const [outcome, setOutcome] = useState<{ text: string; hasFailed?: boolean } | null>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);

  // The dialog is gone together with the button that opened it.
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus();
  }, [outcome]);

  async function verify({ id, revision, legalName: name }: RecipientDetailDtoOutput) {
    try {
      onVerified(await verification.mutateAsync({ id, data: { revision } }));
      setOutcome({ text: t("verification.done", { name }) });
    } catch (error) {
      if (apiErrorCode(error) !== RECIPIENT_CHANGED || (await reload()).isError) throw error;
      setOutcome({ text: apiErrorText(error, t("verification.failed")), hasFailed: true });
    }
  }

  if (recipients.length === 0) {
    return <p className="text-muted-foreground">{t("noRecipients")}</p>;
  }
  return (
    <>
      <div ref={outcomeRef} tabIndex={-1} className="outline-none empty:hidden">
        {outcome && <Note variant={outcome.hasFailed ? "warning" : "info"}>{outcome.text}</Note>}
      </div>
      <ul aria-label={t("recipients")} className="flex flex-col gap-7">
        {recipients.map((recipient) => (
          <li key={recipient.id} className="flex flex-col gap-3">
            <h4 className="font-bold">{recipient.legalName}</h4>
            <RecipientDetails recipient={recipient} />
            {!recipient.verifiedAt && (
              <div>
                <QuestionDialog
                  // An open question about details that have changed since closes.
                  key={recipient.revision}
                  trigger={
                    <Button
                      variant="outline"
                      aria-label={t("verification.actionOf", { name: recipient.legalName })}
                    >
                      {t("verification.action")}
                    </Button>
                  }
                  title={t("verification.title")}
                  text={t("verification.text", {
                    iban: formatIban(recipient.iban),
                    holder: recipient.accountHolder,
                  })}
                  action={{
                    label: t("verification.action"),
                    pending: t("verification.pending"),
                  }}
                  failed={t("verification.failed")}
                  onConfirm={() => verify(recipient)}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
