"use client";

import { rejectApplicationSchema } from "@fesvebi/shared/school-application";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { FieldErrorText } from "@/components/field-error-text";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

interface ApplicationReviewFormProps {
  isPending: boolean;
  onApprove: () => void;
  onReject: (reviewNote: string) => void;
}

/** Sending the form rejects the application. An approval does not need the note. */
export function ApplicationReviewForm({
  isPending,
  onApprove,
  onReject,
}: ApplicationReviewFormProps) {
  const t = useTranslations("applicationReview");
  const { register, handleSubmit, clearErrors, formState } = useForm({
    resolver: zodResolver(rejectApplicationSchema),
    defaultValues: { reviewNote: "" },
  });
  const isNoteMissing = Boolean(formState.errors.reviewNote);

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => void handleSubmit(({ reviewNote }) => onReject(reviewNote))(event)}
    >
      <Field>
        <FieldLabel htmlFor="review-note">{t("note")}</FieldLabel>
        <Textarea
          id="review-note"
          rows={3}
          maxLength={rejectApplicationSchema.shape.reviewNote.maxLength ?? undefined}
          aria-invalid={isNoteMissing}
          aria-describedby="review-note-description"
          {...register("reviewNote")}
        />
        {isNoteMissing ? (
          <FieldErrorText id="review-note-description">{t("noteMissing")}</FieldErrorText>
        ) : (
          <FieldDescription id="review-note-description">{t("noteHint")}</FieldDescription>
        )}
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={isPending}
          onClick={() => {
            clearErrors();
            onApprove();
          }}
        >
          {t("approve")}
        </Button>
        <Button type="submit" variant="destructive" disabled={isPending}>
          {t("reject")}
        </Button>
      </div>
      <p className="text-[15px] text-muted-foreground">{t("approveHint")}</p>
    </form>
  );
}
