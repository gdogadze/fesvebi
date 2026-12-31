"use client";

import {
  type LedgerCorrectedDto,
  ledgerCorrect,
  type LedgerEntryPageDtoItemsItem,
} from "@fesvebi/api-client";
import { IDEMPOTENCY_KEY_HEADER } from "@fesvebi/shared/idempotency";
import { CORRECTION_REASON_MAX_LENGTH, correctLedgerEntrySchema } from "@fesvebi/shared/ledger";
import { formatGel } from "@fesvebi/shared/money";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useController, useForm } from "react-hook-form";
import { Note } from "@/components/note";
import { QuestionDetails } from "@/components/question-details";
import { QuestionDialog } from "@/components/question-dialog";
import { TextareaField } from "@/components/textarea-field";
import { Button } from "@/components/ui/button";
import { AmountField } from "@/features/rounds/components/amount-field";
import { useFormatDay } from "@/lib/format-day";

interface LedgerCorrectionProps {
  entry: LedgerEntryPageDtoItemsItem;
  /** The caller takes the dialog away. */
  onCorrected: (corrected: LedgerCorrectedDto) => void;
}

/** The button of an entry with the dialog that corrects it, built from `school-pledge-confirm`. */
export function LedgerCorrection({ entry, onCorrected }: LedgerCorrectionProps) {
  const t = useTranslations("operatorLedger");
  const formatDay = useFormatDay();
  // One key for one opening, so that a second try after a lost answer does not correct twice.
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const { register, control, reset, trigger, getValues, formState } = useForm({
    resolver: zodResolver(correctLedgerEntrySchema),
    defaultValues: { amountTetri: "", reason: "" },
  });
  // Registered before the other field: an invalid form focuses its first field in this order.
  const { field: amountField } = useController({ control, name: "amountTetri" });
  const { errors } = formState;
  const type = t(`types.${entry.type}`);
  const name = entry.referenceCode ? `${type} ${entry.referenceCode}` : type;
  const day = formatDay(entry.occurredAt);
  const amount = formatGel(BigInt(entry.amountTetri));

  function start() {
    setIdempotencyKey(crypto.randomUUID());
    reset();
  }

  async function correct() {
    const headers = { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey };
    onCorrected(await ledgerCorrect(entry.id, getValues(), { headers }));
  }

  return (
    <QuestionDialog
      trigger={
        <Button
          variant="link"
          size="sm"
          aria-label={t("correctOf", { name, day, amount })}
          className="px-0 underline"
        >
          {t("correct")}
        </Button>
      }
      title={t("correctTitle")}
      text={
        <>
          {t("correctText", { name, day })}
          <QuestionDetails
            details={[
              { name: t("original"), value: amount },
              { name: t("current"), value: formatGel(BigInt(entry.correctedTetri)) },
            ]}
          />
        </>
      }
      action={{ label: t("correct"), pending: t("correcting") }}
      failed={t("correctFailed")}
      onOpen={start}
      isReady={() => trigger(undefined, { shouldFocus: true })}
      onConfirm={correct}
    >
      <AmountField
        {...amountField}
        isSigned
        id="correction-amount"
        label={t("amount")}
        hint={t(BigInt(entry.amountTetri) < 0n ? "expenseHint" : "amountHint")}
        error={errors.amountTetri && t("amountInvalid")}
        unit={t("currency")}
      />
      <TextareaField
        id="correction-reason"
        label={t("reason")}
        hint={t("reasonHint")}
        error={errors.reason && t("reasonMissing")}
        maxLength={CORRECTION_REASON_MAX_LENGTH}
        {...register("reason")}
      />
      <Note>
        <p>{t("irreversible")}</p>
        {entry.type === "DONATION_CONFIRMED" && <p>{t("reversal")}</p>}
      </Note>
    </QuestionDialog>
  );
}
