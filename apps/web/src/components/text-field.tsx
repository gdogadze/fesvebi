import type { ComponentProps, ReactNode } from "react";
import { FieldErrorText } from "@/components/field-error-text";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface TextFieldProps extends ComponentProps<typeof Input> {
  id: string;
  label: ReactNode;
  hint?: string;
  error?: string;
}

/** A one-line form field. The error takes the place of the hint. */
export function TextField({ id, label, hint, error, ...input }: TextFieldProps) {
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
