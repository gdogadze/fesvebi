"use client";

import {
  type RecipientDetailDtoOutput,
  type SchoolRoundDto,
  schoolRoundsCreate,
  schoolRoundsTransition,
  schoolRoundsUpdate,
} from "@fesvebi/api-client";
import { roundDraftSchema, roundTermsSchema } from "@fesvebi/shared/rounds/terms";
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
import { useTransitionErrorText } from "@/features/rounds/transition-error";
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

/** The terms that the review needs, in the order of the form. */
const FIELD_ORDER = [
  "goalTetri",
  "minScholarshipNetTetri",
  "selectionCriteria",
  "eligibleGroup",
  "allocationRule",
  ...DATES,
  "recipientId",
  "disburserId",
  "taxNote",
  "refundPolicy",
  "feePolicy",
] as const satisfies TermName[];

/** The code of Zod for a rule between two terms. */
const BROKEN_RULE = "custom";
/** The error of a term without which the round cannot be reviewed. */
const MISSING = "missing";

/** An empty term of a draft is `null`. */
const asTerm = { setValueAs: (value: string | null) => value?.trim() || null };

interface RoundFormProps {
  /** The draft to change. Without it the form creates one. */
  round?: SchoolRoundDto;
  /** All rounds of the program. */
  rounds: SchoolRoundDto[];
  recipients: RecipientDetailDtoOutput[];
  /** The draft was saved but not sent for review, so the form stays open. */
  onStored: (round: SchoolRoundDto) => void;
  /** The draft was saved, or also sent for review. */
  onSaved: (round: SchoolRoundDto) => void;
}

/** The terms of a round. A draft can be saved half-filled, but the review needs all of them. */
export function RoundForm({
  round: opened,
  rounds,
  recipients,
  onStored,
  onSaved,
}: RoundFormProps) {
  const t = useTranslations("rounds.terms");
  const tRounds = useTranslations("rounds");
  const tTypes = useTranslations("recipients.types");
  const tReview = useTranslations("rounds.transitions.IN_REVIEW");
  const apiErrorText = useApiErrorText();
  const transitionErrorText = useTransitionErrorText();
  // A new round exists as soon as it is saved, also when the review then refuses it.
  const [round, setRound] = useState(opened);
  const [isForReview, setIsForReview] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { register, control, handleSubmit, trigger, setError, reset, formState } = useForm({
    resolver: zodResolver(roundDraftSchema),
    defaultValues: formValues(round),
  });
  const { errors, dirtyFields, isSubmitting, isSubmitted } = formState;
  const chosenIds = useWatch({ control, name: ["recipientId", "disburserId"] });
  const previousRounds = possiblePreviousRounds(rounds, round);

  function save(draft: TermsInput): Promise<SchoolRoundDto> {
    return round ? schoolRoundsUpdate(round.id, onlyChanged(draft)) : schoolRoundsCreate(draft);
  }

  async function saveDraft(terms: z.output<typeof roundDraftSchema>) {
    setIsForReview(false);
    setFailure(null);
    try {
      onSaved(await save(roundDraftSchema.encode(terms)));
    } catch (error) {
      setFailure(apiErrorText(error, t("saveFailed")));
    }
  }

  async function sendForReview(terms: z.output<typeof roundDraftSchema>) {
    setIsForReview(true);
    setFailure(null);
    const draft = roundDraftSchema.encode(terms);
    if (showMissing(draft)) return;
    let saved: SchoolRoundDto;
    try {
      saved = await save(draft);
    } catch (error) {
      setFailure(apiErrorText(error, t("saveFailed")));
      return;
    }
    try {
      onSaved(await schoolRoundsTransition(saved.id, { to: "IN_REVIEW" }));
    } catch (error) {
      setRound(saved);
      reset(formValues(saved));
      onStored(saved);
      setFailure(transitionErrorText(error, tReview("failed")));
    }
  }

  /** Marks the empty terms and moves the focus to the first. Tells whether there are any. */
  function showMissing(draft: TermsInput): boolean {
    const { error } = roundTermsSchema.safeParse(draft);
    const missing = new Set(error?.issues.map(({ path }) => path[0]));
    const names = FIELD_ORDER.filter((name) => missing.has(name));
    names.forEach((name, index) => setError(name, { type: MISSING }, { shouldFocus: index === 0 }));
    return names.length > 0;
  }

  /** The other terms may have newer values from another administrator. */
  function onlyChanged(draft: TermsInput): TermsInput {
    return Object.fromEntries(Object.entries(draft).filter(([name]) => name in dirtyFields));
  }

  /** An empty term cannot break a rule, and checking it as part of a draft would remove its mark. */
  const isMarkedMissing = (name: TermName) => errors[name]?.type === MISSING;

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
              if (name !== "goalTetri" || !isSubmitted) return;
              if (!isMarkedMissing("minScholarshipNetTetri")) {
                void trigger("minScholarshipNetTetri");
              }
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
        {...register(name, {
          ...asTerm,
          deps: DATES.slice(index + 1).filter((later) => !isMarkedMissing(later)),
        })}
      />
    );
  }

  /** What every text needs. */
  function text(name: TextName) {
    return {
      id: name,
      label: t(name),
      autoComplete: "off",
      error: errors[name] && t("invalid.text"),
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
        error={errors[name] && t(recipients.length === 0 ? "noRecipients" : "invalid.recipient")}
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
      onSubmit={(event) => void handleSubmit(saveDraft)(event)}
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
      <Note variant="warning">{t("public")}</Note>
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
        <div className="flex flex-wrap gap-3.5">
          {/* Not a submit button: Enter in a field must not send what cannot be taken back. */}
          <ActionButton isBlocked={isSubmitting} onClick={() => void handleSubmit(sendForReview)()}>
            {tReview(isSubmitting && isForReview ? "pending" : "action")}
          </ActionButton>
          <ActionButton type="submit" variant="outline" isBlocked={isSubmitting}>
            {t(isSubmitting && !isForReview ? "saving" : "save")}
          </ActionButton>
        </div>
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
