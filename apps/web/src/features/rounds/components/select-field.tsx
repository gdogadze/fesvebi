import type { ComponentProps } from "react";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";

interface SelectFieldProps extends ComponentProps<typeof NativeSelect> {
  id: string;
  label: string;
  hint?: string;
}

export function SelectField({ id, label, hint, ...select }: SelectFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} aria-describedby={hint ? `${id}-description` : undefined} {...select} />
      {hint && <FieldDescription id={`${id}-description`}>{hint}</FieldDescription>}
    </Field>
  );
}
