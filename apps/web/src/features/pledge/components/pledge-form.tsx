"use client";

import { type CreatePledgeDto, donationsCreate, type PledgeCreatedDto } from "@fesvebi/api-client";
import { IDEMPOTENCY_KEY_HEADER } from "@fesvebi/shared/idempotency";
import { tetriCodec } from "@fesvebi/shared/money";
import {
  createPledgeSchema,
  DONOR_EMAIL_MAX_LENGTH,
  PUBLIC_NAME_MAX_LENGTH,
} from "@fesvebi/shared/pledge";
import type { PublicRound } from "@fesvebi/shared/rounds/public-round";
import { TURNSTILE_TOKEN_HEADER } from "@fesvebi/shared/turnstile";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useController, useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { useTurnstile } from "@/components/use-turnstile";
import { AmountField } from "@/features/rounds/components/amount-field";
import { useApiErrorText } from "@/lib/api-error";
import { authClient } from "@/lib/auth-client";

interface PledgeFormProps {
  round: PublicRound;
  onCreated: (pledge: PledgeCreatedDto) => void;
  /** Also gets the errors that the form itself explains. */
  onFailed: (error: unknown) => void;
}

export function PledgeForm({ round, onCreated, onFailed }: PledgeFormProps) {
  const t = useTranslations("donate");
  const apiErrorText = useApiErrorText();
  const { widgetRef, onTokenChange, onFailure, withToken } = useTurnstile();
  const keyOf = useIdempotencyKey();
  const [failure, setFailure] = useState<string | null>(null);
  const { register, control, handleSubmit, getValues, setValue, formState } = useForm({
    resolver: zodResolver(createPledgeSchema),
    defaultValues: { amountTetri: "", donorEmail: "", publicName: "" },
  });
  // Registered before the other fields: an invalid form focuses its first field in this order.
  const { field: amountField } = useController({ control, name: "amountTetri" });
  const { errors, isSubmitting } = formState;

  const { data: session } = authClient.useSession();
  const accountEmail = session?.user.email;
  useEffect(() => {
    if (accountEmail && !getValues("donorEmail")) setValue("donorEmail", accountEmail);
  }, [accountEmail, getValues, setValue]);

  async function submit({ amountTetri, ...donor }: z.output<typeof createPledgeSchema>) {
    setFailure(null);
    const pledge = { ...donor, amountTetri: tetriCodec.encode(amountTetri) };
    try {
      const created = await withToken((token) =>
        donationsCreate(round.id, pledge, {
          headers: { [TURNSTILE_TOKEN_HEADER]: token, [IDEMPOTENCY_KEY_HEADER]: keyOf(pledge) },
        }),
      );
      onCreated(created);
    } catch (error) {
      setFailure(apiErrorText(error, t("failed")));
      onFailed(error);
    }
  }

  return (
    <>
      <Recipient round={round} />
      <form
        noValidate
        className="mt-1.5 flex flex-col gap-5"
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <AmountField
          {...amountField}
          id="amount"
          label={t("amount")}
          hint={t("amountHint")}
          error={errors.amountTetri && t("amountInvalid")}
          unit={t("currency")}
          className="h-16 text-2xl font-bold"
        />
        <TextField
          id="email"
          label={t("email")}
          hint={t("emailHint")}
          error={errors.donorEmail && t("emailInvalid")}
          type="email"
          autoComplete="email"
          maxLength={DONOR_EMAIL_MAX_LENGTH}
          {...register("donorEmail")}
        />
        <TextField
          id="public-name"
          label={t.rich("publicName", {
            optional: (text) => <span className="font-normal text-muted-foreground">{text}</span>,
          })}
          hint={t("publicNameHint")}
          // Not the name of the account holder by mistake: this one is shown to everyone.
          autoComplete="off"
          maxLength={PUBLIC_NAME_MAX_LENGTH}
          {...register("publicName")}
        />
        <TurnstileWidget ref={widgetRef} onTokenChange={onTokenChange} onFailure={onFailure} />
        <Note>{t("bankFee")}</Note>
        <div>
          <ActionButton type="submit" size="lg" className="w-full" isBlocked={isSubmitting}>
            {t(isSubmitting ? "submitting" : "submit")}
          </ActionButton>
          <div aria-live="polite">
            {failure && (
              <div className="pt-5">
                <Note variant="warning">{failure}</Note>
              </div>
            )}
          </div>
        </div>
      </form>
      <p className="text-base">
        {t.rich("noCharge", {
          link: (text) => (
            <Link
              href={`/rounds/${round.id}`}
              className="rounded-md text-primary underline underline-offset-4 outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {text}
            </Link>
          ),
        })}
      </p>
    </>
  );
}

/** Who gets the money, shown before the donor decides. */
function Recipient({ round: { recipient, program, number } }: { round: PublicRound }) {
  const t = useTranslations("donate");
  const tRounds = useTranslations("rounds");
  const tTypes = useTranslations("recipients.types");
  if (!recipient) return null;
  return (
    <div className="rounded-2xl bg-muted px-5 py-4.5 wrap-anywhere">
      <p className="text-[15px] text-muted-foreground">{t("recipient")}</p>
      <p className="mt-0.5 text-[19px] font-bold">{recipient.legalName}</p>
      <p className="mt-0.5 text-base">
        {t("recipientOf", {
          type: tTypes(recipient.type),
          round: tRounds("fullName", { program: program.title, number }),
        })}
      </p>
    </div>
  );
}

/**
 * Sending the same data again repeats the request, so it gets the key of the first one. The API
 * answers a repeated key with the first pledge, so changed data is a new request.
 */
function useIdempotencyKey() {
  const lastRef = useRef<{ data: string; key: string } | null>(null);
  return (pledge: CreatePledgeDto): string => {
    const data = JSON.stringify(pledge);
    if (lastRef.current?.data !== data) lastRef.current = { data, key: crypto.randomUUID() };
    return lastRef.current.key;
  };
}
