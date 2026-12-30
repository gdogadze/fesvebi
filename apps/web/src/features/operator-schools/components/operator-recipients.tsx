"use client";

import { type RecipientDetailDtoOutput, useOperatorRecipientsVerify } from "@fesvebi/api-client";
import { formatIban } from "@fesvebi/shared/iban";
import { RECIPIENT_CHANGED } from "@fesvebi/shared/recipient";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type Outcome, OutcomeNote } from "@/components/outcome-note";
import { QuestionDialog } from "@/components/question-dialog";
import { Button } from "@/components/ui/button";
import { RecipientDetails } from "@/features/recipients/components/recipient-details";
import { apiErrorCode } from "@/lib/api-error";

interface OperatorRecipientsProps {
  recipients: RecipientDetailDtoOutput[];
  onVerified: (recipient: RecipientDetailDtoOutput) => void;
  /** Loads the school again. */
  reload: () => Promise<{ isError: boolean }>;
}

/** The bank details of a school in full. The operator verifies them one by one. */
export function OperatorRecipients({ recipients, onVerified, reload }: OperatorRecipientsProps) {
  const t = useTranslations("operatorSchools");
  const tErrors = useTranslations("errors");
  const verification = useOperatorRecipientsVerify();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [known, setKnown] = useState(recipients);

  // The school can change its details at any time, also while the operator reads them.
  if (known !== recipients) {
    setKnown(recipients);
    if (hasNewRevision(known, recipients)) {
      setOutcome({ text: tErrors(RECIPIENT_CHANGED), hasFailed: true, isUnasked: true });
    }
  }

  async function verify({ id, revision, legalName: name }: RecipientDetailDtoOutput) {
    try {
      onVerified(await verification.mutateAsync({ id, data: { revision } }));
      setOutcome({ text: t("verification.done", { name }) });
    } catch (error) {
      // The new details bring their own warning, and close the question about the old ones.
      if (apiErrorCode(error) !== RECIPIENT_CHANGED || (await reload()).isError) throw error;
    }
  }

  if (recipients.length === 0) {
    return <p className="text-muted-foreground">{t("noRecipients")}</p>;
  }
  return (
    <>
      <OutcomeNote outcome={outcome} />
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

/** Whether the details of a recipient that was already here have changed. */
function hasNewRevision(before: RecipientDetailDtoOutput[], now: RecipientDetailDtoOutput[]) {
  const revisions = new Map(before.map(({ id, revision }) => [id, revision]));
  return now.some(({ id, revision }) => revisions.has(id) && revisions.get(id) !== revision);
}
