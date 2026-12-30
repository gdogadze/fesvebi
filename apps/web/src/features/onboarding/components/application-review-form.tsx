"use client";

import { rejectApplicationSchema } from "@fesvebi/shared/school-application";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { ActionButton } from "@/components/action-button";
import { FieldErrorText } from "@/components/field-error-text";
import { Note } from "@/components/note";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

interface ApplicationReviewFormProps {
  /** The decision that is being saved. */
  pending: "approve" | "reject" | null;
  /** Why the last decision was not saved. */
  failure: string | null;
  onApprove: () => void;
  onReject: (reviewNote: string) => void;
}

/** Sending the form rejects the application. An approval does not need the note. */
export function ApplicationReviewForm({
  pending,
  failure,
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
        <ActionButton
          isBlocked={pending !== null}
          onClick={() => {
            clearErrors();
            onApprove();
          }}
        >
          {t(pending === "approve" ? "approving" : "approve")}
        </ActionButton>
        <ActionButton type="submit" variant="destructive" isBlocked={pending !== null}>
          {t(pending === "reject" ? "rejecting" : "reject")}
        </ActionButton>
      </div>
      <div aria-live="polite" className="empty:sr-only">
        {failure && <Note variant="warning">{failure}</Note>}
      </div>
      <p className="text-[15px] text-muted-foreground">{t("approveHint")}</p>
    </form>
  );
}
