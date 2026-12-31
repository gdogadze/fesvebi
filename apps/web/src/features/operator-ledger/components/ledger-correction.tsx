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
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

interface LedgerCorrectionProps {
  entry: LedgerEntryPageDtoItemsItem;
  /** The caller takes the dialog away. */
  onCorrected: (corrected: LedgerCorrectedDto) => void;
  /** The entry may have been corrected all the same: by this request or by someone else. */
  onFailed: (error: unknown) => void;
}

/** The button of an entry with the dialog that corrects it, built from `school-pledge-confirm`. */
export function LedgerCorrection({ entry, onCorrected, onFailed }: LedgerCorrectionProps) {
  const t = useTranslations("operatorLedger");
  const formatDay = useFormatDay();
  // The same data has one key for one opening: a second try after a lost answer corrects once.
  const keyOf = useIdempotencyKey();
  const [openings, setOpenings] = useState(0);
  const { register, control, reset, trigger, getValues, formState } = useForm({
    resolver: zodResolver(correctLedgerEntrySchema.omit({ correctedTetri: true })),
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
    setOpenings((count) => count + 1);
    reset();
  }

  async function correct() {
    const change = getValues();
    // Without the current amount: after a lost answer it is a new one, but the request is the same.
    const headers = { [IDEMPOTENCY_KEY_HEADER]: keyOf({ openings, ...change }) };
    const { id, correctedTetri } = entry;
    try {
      onCorrected(await ledgerCorrect(id, { ...change, correctedTetri }, { headers }));
    } catch (error) {
      onFailed(error);
      throw error;
    }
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
      unanswered={t("correctUnanswered")}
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
