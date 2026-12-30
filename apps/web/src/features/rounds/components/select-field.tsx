import type { ComponentProps } from "react";
import { FieldErrorText } from "@/components/field-error-text";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";

interface SelectFieldProps extends ComponentProps<typeof NativeSelect> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

/** The error takes the place of the hint. */
export function SelectField({ id, label, hint, error, ...select }: SelectFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-description` : undefined}
        {...select}
      />
      {error ? (
        <FieldErrorText id={`${id}-description`}>{error}</FieldErrorText>
      ) : (
        hint && <FieldDescription id={`${id}-description`}>{hint}</FieldDescription>
      )}
    </Field>
  );
}
