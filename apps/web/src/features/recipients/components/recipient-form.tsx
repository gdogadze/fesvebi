"use client";

import {
  type RecipientDetailDtoOutput,
  schoolRecipientsCreate,
  schoolRecipientsUpdate,
} from "@fesvebi/api-client";
import { formatIban } from "@fesvebi/shared/iban";
import {
  PAYMENT_CODE_PLACEHOLDER,
  recipientEntitySchema,
  recipientTypeSchema,
} from "@fesvebi/shared/recipient";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { FormSection } from "@/components/form-section";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useApiErrorText } from "@/lib/api-error";
import { focusOnMount } from "@/lib/focus-on-mount";

type Recipient = z.infer<typeof recipientEntitySchema>;
/** The select offers only types that exist. */
type TextFieldName = Exclude<keyof Recipient, "type">;

const { legalName, accountHolder, bankName, paymentPurposeTemplate } = recipientEntitySchema.shape;

interface RecipientFormProps {
  /** The details to change. Without them the form adds new ones. */
  recipient?: RecipientDetailDtoOutput;
  onSaved: (recipient: RecipientDetailDtoOutput) => void;
  onCancel: () => void;
}

/** Adds or changes bank details. It takes the place of their list, and the focus. */
export function RecipientForm({ recipient, onSaved, onCancel }: RecipientFormProps) {
  const t = useTranslations("recipients");
  const tPanel = useTranslations("panel");
  const apiErrorText = useApiErrorText();
  const [failure, setFailure] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(recipientEntitySchema),
    defaultValues: formValues(recipient),
  });
  const { errors, isSubmitting } = formState;

  /** What every required text field needs. */
  function field(name: Exclude<TextFieldName, "treasuryCode">) {
    return {
      id: name,
      label: t(name),
      error: errorOf(name),
      autoComplete: "off",
      ...register(name),
    };
  }

  function errorOf(name: TextFieldName) {
    return errors[name] && t(`invalid.${name}`, { code: PAYMENT_CODE_PLACEHOLDER });
  }

  async function submit(details: Recipient) {
    setFailure(null);
    try {
      onSaved(
        await (recipient
          ? schoolRecipientsUpdate(recipient.id, details)
          : schoolRecipientsCreate(details)),
      );
    } catch (error) {
      setFailure(apiErrorText(error, t("saveFailed")));
    }
  }

  return (
    <form
      noValidate
      aria-labelledby="recipient-form-title"
      className="flex max-w-160 flex-col gap-8"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <h2
        id="recipient-form-title"
        ref={focusOnMount}
        tabIndex={-1}
        className="text-2xl leading-tight font-bold outline-none"
      >
        {t(recipient ? "editTitle" : "addTitle")}
      </h2>
      {recipient?.verifiedAt && <Note variant="warning">{t("editWarning")}</Note>}
      <FormSection title={t("sections.recipient")}>
        <Field>
          <FieldLabel htmlFor="type">{t("type")}</FieldLabel>
          <NativeSelect id="type" {...register("type")}>
            {recipientTypeSchema.options.map((type) => (
              <NativeSelectOption key={type} value={type}>
                {t(`types.${type}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <TextField {...field("legalName")} maxLength={legalName.maxLength ?? undefined} />
        <TextField {...field("identificationCode")} inputMode="numeric" />
      </FormSection>
      <FormSection title={t("sections.account")}>
        <TextField
          {...field("accountHolder")}
          hint={t("accountHolderHint")}
          maxLength={accountHolder.maxLength ?? undefined}
        />
        <TextField
          {...field("iban")}
          hint={t("ibanHint")}
          autoCapitalize="characters"
          spellCheck={false}
          className="tabular-nums"
        />
        <TextField {...field("bankName")} maxLength={bankName.maxLength ?? undefined} />
        <TextField
          id="treasuryCode"
          label={t("treasuryCode")}
          hint={t("treasuryCodeHint")}
          error={errorOf("treasuryCode")}
          inputMode="numeric"
          autoComplete="off"
          {...register("treasuryCode", {
            setValueAs: (value: string | null) => value?.trim() || null,
          })}
        />
      </FormSection>
      <FormSection title={t("sections.purpose")}>
        <TextField
          {...field("paymentPurposeTemplate")}
          hint={t("paymentPurposeTemplateHint", { code: PAYMENT_CODE_PLACEHOLDER })}
          spellCheck={false}
          maxLength={paymentPurposeTemplate.maxLength ?? undefined}
        />
      </FormSection>
      <div>
        <div className="flex flex-wrap gap-3.5">
          <ActionButton type="submit" isBlocked={isSubmitting}>
            {t(isSubmitting ? "saving" : "save")}
          </ActionButton>
          <ActionButton variant="outline" isBlocked={isSubmitting} onClick={onCancel}>
            {tPanel("back")}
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

function formValues(recipient: RecipientDetailDtoOutput | undefined): Recipient {
  if (!recipient) {
    return {
      type: "SCHOOL",
      legalName: "",
      identificationCode: "",
      accountHolder: "",
      iban: "",
      bankName: "",
      treasuryCode: null,
      paymentPurposeTemplate: PAYMENT_CODE_PLACEHOLDER,
    };
  }
  return { ...recipient, iban: formatIban(recipient.iban) };
}
