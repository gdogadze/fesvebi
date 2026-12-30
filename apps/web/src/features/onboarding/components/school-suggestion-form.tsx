"use client";

import { schoolSuggestionsSubmit } from "@fesvebi/api-client";
import { schoolSuggestionSchema } from "@fesvebi/shared/school-suggestion";
import { TURNSTILE_TOKEN_HEADER } from "@fesvebi/shared/turnstile";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useTurnstile } from "@/components/use-turnstile";
import { MunicipalitySelect } from "@/features/onboarding/components/municipality-select";
import { useApiErrorText } from "@/lib/api-error";

type SchoolSuggestion = z.infer<typeof schoolSuggestionSchema>;

const { schoolName, message, suggesterEmail } = schoolSuggestionSchema.shape;
const asOptional = { setValueAs: (value?: string) => value?.trim() || undefined };

const optional = (text: ReactNode) => (
  <span className="font-normal text-muted-foreground">{text}</span>
);

export function SchoolSuggestionForm({ onSent }: { onSent: () => void }) {
  const t = useTranslations("schoolSuggestion");
  const apiErrorText = useApiErrorText();
  const { widgetRef, onTokenChange, onFailure, withToken } = useTurnstile();
  const [failure, setFailure] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schoolSuggestionSchema),
    defaultValues: { schoolName: "" },
  });
  const { errors, isSubmitting } = formState;

  async function submit(suggestion: SchoolSuggestion) {
    setFailure(null);
    try {
      await withToken((token) =>
        schoolSuggestionsSubmit(suggestion, { headers: { [TURNSTILE_TOKEN_HEADER]: token } }),
      );
      onSent();
    } catch (error) {
      setFailure(apiErrorText(error, t("failed")));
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
        error={errors.schoolName && t("schoolNameMissing")}
        autoComplete="off"
        maxLength={schoolName.maxLength ?? undefined}
        {...register("schoolName")}
      />
      <MunicipalitySelect
        id="municipality"
        label={t.rich("municipality", { optional })}
        placeholder={t("chooseMunicipality")}
        {...register("municipalityId", asOptional)}
      />
      <Field>
        <FieldLabel htmlFor="message">{t.rich("message", { optional })}</FieldLabel>
        <Textarea
          id="message"
          rows={3}
          maxLength={message.unwrap().maxLength ?? undefined}
          aria-describedby="message-hint"
          {...register("message", asOptional)}
        />
        <FieldDescription id="message-hint">{t("messageHint")}</FieldDescription>
      </Field>
      <TextField
        id="email"
        label={t.rich("email", { optional })}
        hint={t("emailHint")}
        error={errors.suggesterEmail && t("emailInvalid")}
        type="email"
        autoComplete="email"
        maxLength={suggesterEmail.unwrap().maxLength ?? undefined}
        {...register("suggesterEmail", asOptional)}
      />
      <TurnstileWidget ref={widgetRef} onTokenChange={onTokenChange} onFailure={onFailure} />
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
  );
}
