"use client";

import { schoolApplicationsSubmit } from "@fesvebi/api-client";
import {
  AUTHORIZATION_LETTER_UNUSABLE,
  schoolApplicationSchema,
} from "@fesvebi/shared/school-application";
import { TURNSTILE_TOKEN_HEADER } from "@fesvebi/shared/turnstile";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { FieldErrorText } from "@/components/field-error-text";
import { Note } from "@/components/note";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { useTurnstile } from "@/components/use-turnstile";
import { FileUpload } from "@/features/files/components/file-upload";
import { MunicipalitySelect } from "@/features/onboarding/components/municipality-select";
import { apiErrorCode, useApiErrorText } from "@/lib/api-error";

type SchoolApplication = z.infer<typeof schoolApplicationSchema>;

const { schoolName, contactName, contactEmail } = schoolApplicationSchema.shape;

interface SchoolApplicationFormProps {
  /** Receives the contact email of the sent application. */
  onSent: (contactEmail: string) => void;
}

export function SchoolApplicationForm({ onSent }: SchoolApplicationFormProps) {
  const t = useTranslations("schoolApplication");
  const tErrors = useTranslations("errors");
  const apiErrorText = useApiErrorText();
  const { widgetRef, onTokenChange, withToken } = useTurnstile();
  const [isUploading, setIsUploading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { register, control, handleSubmit, setValue, setError, formState } = useForm({
    resolver: zodResolver(schoolApplicationSchema),
    defaultValues: {
      schoolName: "",
      registryCode: "",
      municipalityId: "",
      contactName: "",
      contactEmail: "",
      authorizationLetterFileId: "",
    },
  });
  const { errors, isSubmitting } = formState;
  const errorOf = (name: keyof SchoolApplication) => errors[name] && t(`invalid.${name}`);

  async function submit(application: SchoolApplication) {
    setFailure(null);
    try {
      await withToken((token) =>
        schoolApplicationsSubmit(application, { headers: { [TURNSTILE_TOKEN_HEADER]: token } }),
      );
      onSent(application.contactEmail);
    } catch (error) {
      if (apiErrorCode(error) === AUTHORIZATION_LETTER_UNUSABLE) {
        setValue("authorizationLetterFileId", "");
        setError(
          "authorizationLetterFileId",
          { type: AUTHORIZATION_LETTER_UNUSABLE },
          { shouldFocus: true },
        );
      } else {
        setFailure(apiErrorText(error, t("failed")));
      }
    }
  }

  return (
    <form
      noValidate
      className="mt-1 flex flex-col gap-5"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <TextField
        id="school-name"
        label={t("schoolName")}
        error={errorOf("schoolName")}
        autoComplete="organization"
        maxLength={schoolName.maxLength ?? undefined}
        {...register("schoolName")}
      />
      <TextField
        id="registry-code"
        label={t("registryCode")}
        error={errorOf("registryCode")}
        inputMode="numeric"
        autoComplete="off"
        {...register("registryCode")}
      />
      <MunicipalitySelect
        id="municipality"
        error={errorOf("municipalityId")}
        {...register("municipalityId")}
      />
      <Separator className="my-1" />
      <TextField
        id="contact-name"
        label={t("contactName")}
        error={errorOf("contactName")}
        autoComplete="name"
        maxLength={contactName.maxLength ?? undefined}
        {...register("contactName")}
      />
      <TextField
        id="contact-email"
        label={t("contactEmail")}
        hint={t("contactEmailHint")}
        error={errorOf("contactEmail")}
        type="email"
        autoComplete="email"
        maxLength={contactEmail.maxLength ?? undefined}
        {...register("contactEmail")}
      />
      <TextField
        id="contact-phone"
        label={t.rich("contactPhone", {
          optional: (text) => <span className="font-normal text-muted-foreground">{text}</span>,
        })}
        error={errorOf("contactPhone")}
        type="tel"
        autoComplete="tel"
        {...register("contactPhone", {
          setValueAs: (value?: string) => value?.trim() || undefined,
        })}
      />
      <Controller
        control={control}
        name="authorizationLetterFileId"
        render={({ field, fieldState: { error } }) => (
          <FileUpload
            id="authorization-letter"
            label={t("letter")}
            hint={t("letterHint")}
            purpose="AUTHORIZATION_LETTER"
            value={field.value}
            onChange={field.onChange}
            onUploadingChange={setIsUploading}
            error={
              error?.type === AUTHORIZATION_LETTER_UNUSABLE
                ? tErrors(AUTHORIZATION_LETTER_UNUSABLE)
                : errorOf("authorizationLetterFileId")
            }
            disabled={isSubmitting}
            withToken={withToken}
            buttonRef={field.ref}
          />
        )}
      />
      <TurnstileWidget ref={widgetRef} onTokenChange={onTokenChange} />
      <div>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting || isUploading}>
          {t(isSubmitting ? "submitting" : "submit")}
        </Button>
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

interface TextFieldProps extends ComponentProps<typeof Input> {
  id: string;
  label: ReactNode;
  hint?: string;
  error?: string;
}

function TextField({ id, label, hint, error, ...input }: TextFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-description` : undefined}
        {...input}
      />
      {error ? (
        <FieldErrorText id={`${id}-description`}>{error}</FieldErrorText>
      ) : (
        hint && <FieldDescription id={`${id}-description`}>{hint}</FieldDescription>
      )}
    </Field>
  );
}
