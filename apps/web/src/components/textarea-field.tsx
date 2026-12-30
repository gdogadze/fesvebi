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

/**
 * A form field for a longer text. The error takes the place of the hint, but not of another
 * description that the caller gives with `aria-describedby`.
 */
export function TextareaField({
  id,
  label,
  hint,
  error,
  "aria-describedby": describedBy,
  ...textarea
}: TextareaFieldProps) {
  const descriptions = [describedBy, (error || hint) && `${id}-description`].filter(Boolean);
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        id={id}
        rows={3}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptions.join(" ") || undefined}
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
