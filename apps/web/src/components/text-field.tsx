import type { ComponentProps, ReactNode } from "react";
import { FieldErrorText } from "@/components/field-error-text";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface TextFieldProps extends ComponentProps<typeof Input> {
  id: string;
  label: ReactNode;
  hint?: string;
  error?: string;
  /** Shown inside the field at its end, such as the sign of the currency. */
  unit?: string;
}

/** A one-line form field. The error takes the place of the hint. */
export function TextField({ id, label, hint, error, unit, className, ...input }: TextFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <Input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-description` : undefined}
          className={cn(unit && "pr-11", className)}
          {...input}
        />
        {unit && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-4 flex items-center font-semibold text-muted-foreground"
          >
            {unit}
          </span>
        )}
      </div>
      {error ? (
        <FieldErrorText id={`${id}-description`}>{error}</FieldErrorText>
      ) : (
        hint && <FieldDescription id={`${id}-description`}>{hint}</FieldDescription>
      )}
    </Field>
  );
}
