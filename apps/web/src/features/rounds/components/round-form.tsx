"use client";

import {
  type RecipientDetailDtoOutput,
  type SchoolRoundDto,
  schoolRoundsCreate,
  schoolRoundsUpdate,
} from "@fesvebi/api-client";
import { roundDraftSchema } from "@fesvebi/shared/rounds/terms";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { FormSection } from "@/components/form-section";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { TextareaField } from "@/components/textarea-field";
import { NativeSelectOption } from "@/components/ui/native-select";
import { AmountField } from "@/features/rounds/components/amount-field";
import { SelectField } from "@/features/rounds/components/select-field";
import { useApiErrorText } from "@/lib/api-error";

type TermsInput = z.input<typeof roundDraftSchema>;
type TermName = keyof TermsInput;
type TextName =
  | "selectionCriteria"
  | "eligibleGroup"
  | "allocationRule"
  | "taxNote"
  | "refundPolicy"
  | "feePolicy";
type AmountName = "goalTetri" | "minScholarshipNetTetri";
type RecipientName = "recipientId" | "disburserId";

const TERM_NAMES = Object.keys(roundDraftSchema.shape) as TermName[];
/** In the order in which they have to follow each other. */
const DATES = [
  "fundraisingStartsAt",
  "fundraisingEndsAt",
  "disbursementDeadline",
  "carryoverDeadline",
] as const;

/** The code of Zod for a rule between two terms. */
const BROKEN_RULE = "custom";

/** An empty term of a draft is `null`. */
const asTerm = { setValueAs: (value: string | null) => value?.trim() || null };

interface RoundFormProps {
  /** The draft to change. Without it the form creates one. */
  round?: SchoolRoundDto;
  /** All rounds of the program. */
  rounds: SchoolRoundDto[];
  recipients: RecipientDetailDtoOutput[];
  onSaved: (round: SchoolRoundDto) => void;
}

/** The terms of a round. A draft can be saved half-filled. */
export function RoundForm({ round, rounds, recipients, onSaved }: RoundFormProps) {
  const t = useTranslations("rounds.terms");
  const tRounds = useTranslations("rounds");
  const tTypes = useTranslations("recipients.types");
  const apiErrorText = useApiErrorText();
  const [failure, setFailure] = useState<string | null>(null);
  const { register, control, handleSubmit, trigger, formState } = useForm({
    resolver: zodResolver(roundDraftSchema),
    defaultValues: formValues(round),
  });
  const { errors, dirtyFields, isSubmitting, isSubmitted } = formState;
  const chosenIds = useWatch({ control, name: ["recipientId", "disburserId"] });
  const previousRounds = possiblePreviousRounds(rounds, round);

  async function submit(terms: z.output<typeof roundDraftSchema>) {
    setFailure(null);
    const draft = roundDraftSchema.encode(terms);
    try {
      onSaved(
        await (round
          ? schoolRoundsUpdate(round.id, onlyChanged(draft))
          : schoolRoundsCreate(draft)),
      );
    } catch (error) {
      setFailure(apiErrorText(error, t("saveFailed")));
    }
  }

  /** The other terms may have newer values from another administrator. */
  function onlyChanged(draft: TermsInput): TermsInput {
    return Object.fromEntries(Object.entries(draft).filter(([name]) => name in dirtyFields));
  }

  function amountField(name: AmountName, hint?: string) {
    const error =
      errors[name] &&
      t(errors[name].type === BROKEN_RULE ? "invalid.minScholarshipNetTetri" : "invalid.amount");
    return (
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <AmountField
            {...field}
            id={name}
            label={t(name)}
            hint={hint}
            error={error}
            unit={t("currency")}
            onChange={(value) => {
              field.onChange(value);
              // The other amount can be wrong only because of this one.
              if (name === "goalTetri" && isSubmitted) void trigger("minScholarshipNetTetri");
            }}
          />
        )}
      />
    );
  }

  function dateField(name: (typeof DATES)[number], index: number) {
    const isOutOfOrder = errors[name]?.type === BROKEN_RULE && name !== "fundraisingStartsAt";
    return (
      <TextField
        key={name}
        id={name}
        type="date"
        label={t(name)}
        error={errors[name] && t(isOutOfOrder ? `invalid.${name}` : "invalid.date")}
        {...register(name, { ...asTerm, deps: DATES.slice(index + 1) })}
      />
    );
  }

  /** What every text needs. */
  function text(name: TextName) {
    return {
      id: name,
      label: t(name),
      autoComplete: "off",
      maxLength: roundDraftSchema.shape[name].unwrap().unwrap().maxLength ?? undefined,
      ...register(name, asTerm),
    };
  }

  function recipientField(name: RecipientName, chosenId: string | null | undefined) {
    const chosen = recipients.find(({ id }) => id === chosenId);
    const hint = chosen && t(chosen.verifiedAt ? "verified" : "unverified");
    return (
      <SelectField
        id={name}
        label={t(name)}
        hint={recipients.length === 0 ? t("noRecipients") : hint}
        {...register(name, asTerm)}
      >
        <NativeSelectOption value="">{t("chooseRecipient")}</NativeSelectOption>
        {recipients.map(({ id, legalName, type }) => (
          <NativeSelectOption key={id} value={id}>
            {t("recipientOption", { name: legalName, type: tTypes(type) })}
          </NativeSelectOption>
        ))}
      </SelectField>
    );
  }

  return (
    <form
      noValidate
      aria-labelledby="round-form-title"
      className="flex min-w-0 flex-col gap-8"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <FormSection title={t("sections.money")}>
        <Pair>
          {amountField("goalTetri")}
          {amountField("minScholarshipNetTetri", t("minScholarshipNetTetriHint"))}
        </Pair>
        {previousRounds.length > 0 && (
          <SelectField
            id="previousRoundId"
            label={t("previousRoundId")}
            hint={t("previousRoundIdHint")}
            {...register("previousRoundId", asTerm)}
          >
            <NativeSelectOption value="">{t("noPreviousRound")}</NativeSelectOption>
            {previousRounds.map(({ id, number }) => (
              <NativeSelectOption key={id} value={id}>
                {tRounds("name", { number })}
              </NativeSelectOption>
            ))}
          </SelectField>
        )}
      </FormSection>
      <FormSection title={t("sections.selection")}>
        <TextareaField {...text("selectionCriteria")} hint={t("selectionCriteriaHint")} />
        <Pair>
          <TextField {...text("eligibleGroup")} />
          <TextField {...text("allocationRule")} />
        </Pair>
      </FormSection>
      <FormSection title={t("sections.dates")}>
        <Pair>{DATES.map(dateField)}</Pair>
      </FormSection>
      <FormSection title={t("sections.recipients")}>
        <Pair>
          {recipientField("recipientId", chosenIds[0])}
          {recipientField("disburserId", chosenIds[1])}
        </Pair>
      </FormSection>
      <FormSection title={t("sections.rules")}>
        <TextareaField {...text("taxNote")} />
        <TextareaField {...text("refundPolicy")} />
        <TextareaField {...text("feePolicy")} />
      </FormSection>
      <div>
        <ActionButton type="submit" isBlocked={isSubmitting}>
          {t(isSubmitting ? "saving" : "save")}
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
  );
}

/** Two fields next to each other, on a phone one under the other. */
function Pair({ children }: { children: ReactNode }) {
  return <div className="grid items-start gap-x-5 gap-y-4.5 sm:grid-cols-2">{children}</div>;
}

function formValues(round: SchoolRoundDto | undefined): TermsInput {
  return Object.fromEntries(TERM_NAMES.map((name) => [name, round?.[name] ?? null]));
}

/** Earlier rounds that no other round follows yet. */
function possiblePreviousRounds(rounds: SchoolRoundDto[], round: SchoolRoundDto | undefined) {
  const taken = new Set(
    rounds.filter(({ id }) => id !== round?.id).map(({ previousRoundId }) => previousRoundId),
  );
  return rounds.filter(({ id, number }) => !taken.has(id) && (!round || number < round.number));
}
