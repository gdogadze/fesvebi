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
} from "@fesvebi/shared/school-pledge";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useController, useForm } from "react-hook-form";
import { Note } from "@/components/note";
import { QuestionDialog } from "@/components/question-dialog";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { AmountField } from "@/features/rounds/components/amount-field";

interface PledgeConfirmationProps {
  pledge: SchoolPledgePageDtoItemsItem;
  /** The caller takes the row away, and the dialog with it. */
  onConfirmed: (confirmed: DonationConfirmedDto) => void;
}

/** The button of a pledge with the dialog of `school-pledge-confirm`. */
export function PledgeConfirmation({ pledge, onConfirmed }: PledgeConfirmationProps) {
  const t = useTranslations("schoolPledges");
  const { id, referenceCode: code, amountTetri } = pledge;
  // One key for one opening, so that a second try after a lost answer does not confirm twice.
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const { register, control, reset, trigger, getValues, formState } = useForm({
    resolver: zodResolver(confirmDonationSchema),
    defaultValues: { receivedTetri: amountTetri, bankDate: "", bankTransactionRef: "" },
  });
  // Registered before the other fields: an invalid form focuses its first field in this order.
  const { field: amountField } = useController({ control, name: "receivedTetri" });
  const { errors } = formState;
  const promised = formatGel(BigInt(amountTetri));

  function start() {
    setIdempotencyKey(crypto.randomUUID());
    reset();
  }

  async function confirm() {
    const headers = { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey };
    onConfirmed(await schoolPledgesConfirm(id, getValues(), { headers }));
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
          <span className="mt-3 flex flex-wrap gap-x-8 gap-y-2 rounded-2xl bg-muted px-5 py-4 sm:hidden">
            <Detail name={t("columns.code")} value={code} />
            <Detail name={t("promised")} value={promised} />
          </span>
        </>
      }
      action={{ label: t("confirm"), pending: t("confirming") }}
      failed={t("confirmFailed")}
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

function Detail({ name, value }: { name: string; value: string }) {
  return (
    <span className="flex flex-1 flex-col">
      <span className="text-[15px] text-muted-foreground">{name}</span>
      <strong className="text-xl tabular-nums">{value}</strong>
    </span>
  );
}
