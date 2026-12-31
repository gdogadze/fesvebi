"use client";

import {
  type DonationConfirmedDto,
  type SchoolPledgePageDtoItemsItem,
  schoolPledgesConfirm,
} from "@fesvebi/api-client";
import { firstDayCodec } from "@fesvebi/shared/day";
import { IDEMPOTENCY_KEY_HEADER } from "@fesvebi/shared/idempotency";
import { formatGel } from "@fesvebi/shared/money";
import {
  BANK_TRANSACTION_REF_MAX_LENGTH,
  confirmDonationSchema,
  PLEDGE_NOT_CONFIRMABLE,
} from "@fesvebi/shared/school-pledge";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useController, useForm } from "react-hook-form";
import { Note } from "@/components/note";
import { QuestionDetails } from "@/components/question-details";
import { QuestionDialog } from "@/components/question-dialog";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { AmountField } from "@/features/rounds/components/amount-field";
import { apiErrorCode } from "@/lib/api-error";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

interface PledgeConfirmationProps {
  pledge: SchoolPledgePageDtoItemsItem;
  /** The caller takes the row away, and the dialog with it. */
  onConfirmed: (confirmed: DonationConfirmedDto) => void;
  /** The same, because the pledge waits for no confirmation any more. */
  onOutdated: () => void;
}

/** The button of a pledge with the dialog of `school-pledge-confirm`. */
export function PledgeConfirmation({ pledge, onConfirmed, onOutdated }: PledgeConfirmationProps) {
  const t = useTranslations("schoolPledges");
  const { id, referenceCode: code, amountTetri } = pledge;
  // The same data has one key for one opening: a second try after a lost answer confirms once.
  const keyOf = useIdempotencyKey();
  const [openings, setOpenings] = useState(0);
  const { register, control, reset, trigger, getValues, formState } = useForm({
    resolver: zodResolver(confirmDonationSchema),
    defaultValues: { receivedTetri: amountTetri, bankDate: "", bankTransactionRef: "" },
  });
  // Registered before the other fields: an invalid form focuses its first field in this order.
  const { field: amountField } = useController({ control, name: "receivedTetri" });
  const { errors } = formState;
  const promised = formatGel(BigInt(amountTetri));

  function start() {
    setOpenings((count) => count + 1);
    reset();
  }

  async function confirm() {
    const transfer = getValues();
    const headers = { [IDEMPOTENCY_KEY_HEADER]: keyOf({ openings, ...transfer }) };
    try {
      onConfirmed(await schoolPledgesConfirm(id, transfer, { headers }));
    } catch (error) {
      if (apiErrorCode(error) !== PLEDGE_NOT_CONFIRMABLE) throw error;
      onOutdated();
    }
  }

  return (
    <QuestionDialog
      trigger={
        <Button
          variant="link"
          size="sm"
          aria-label={t("confirmOf", { code })}
          className="px-0 underline"
        >
          {t("confirm")}
        </Button>
      }
      title={t("confirmTitle")}
      text={
        <>
          <span className="max-sm:hidden">
            {t.rich("confirmText", {
              code,
              amount: promised,
              strong: (text) => <strong>{text}</strong>,
            })}
          </span>
          <QuestionDetails
            className="sm:hidden"
            details={[
              { name: t("columns.code"), value: code },
              { name: t("promised"), value: promised },
            ]}
          />
        </>
      }
      action={{ label: t("confirm"), pending: t("confirming") }}
      failed={t("confirmFailed")}
      unanswered={t("confirmUnanswered")}
      onOpen={start}
      isReady={() => trigger(undefined, { shouldFocus: true })}
      onConfirm={confirm}
    >
      <AmountField
        {...amountField}
        id="received-amount"
        label={t("receivedAmount")}
        hint={t("receivedAmountHint")}
        error={errors.receivedTetri && t("receivedAmountInvalid")}
        unit={t("currency")}
      />
      <TextField
        id="bank-date"
        type="date"
        label={t("bankDate")}
        max={firstDayCodec.encode(new Date())}
        error={errors.bankDate && t("bankDateInvalid")}
        {...register("bankDate")}
      />
      <TextField
        id="transaction-ref"
        label={t("transactionRef")}
        hint={t("transactionRefHint")}
        error={errors.bankTransactionRef && t("transactionRefInvalid")}
        autoComplete="off"
        maxLength={BANK_TRANSACTION_REF_MAX_LENGTH}
        {...register("bankTransactionRef")}
      />
      <Note>{t("irreversible")}</Note>
    </QuestionDialog>
  );
}
