import type { ComponentProps } from "react";
import { FieldErrorText } from "@/components/field-error-text";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

interface TextareaFieldProps extends ComponentProps<typeof Textarea> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

/** A form field for a longer text. The error takes the place of the hint. */
export function TextareaField({ id, label, hint, error, ...textarea }: TextareaFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        id={id}
        rows={3}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-description` : undefined}
        {...textarea}
      />
      {error ? (
        <FieldErrorText id={`${id}-description`}>{error}</FieldErrorText>
      ) : (
        hint && <FieldDescription id={`${id}-description`}>{hint}</FieldDescription>
      )}
    </Field>
  );
}
