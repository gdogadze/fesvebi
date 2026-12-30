"use client";

import { useMunicipalitiesList } from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { FieldErrorText } from "@/components/field-error-text";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

interface MunicipalitySelectProps extends ComponentProps<typeof NativeSelect> {
  id: string;
  label?: ReactNode;
  /** The option for no municipality. */
  placeholder?: string;
  error?: string;
}

export function MunicipalitySelect({
  id,
  label,
  placeholder,
  error,
  ...select
}: MunicipalitySelectProps) {
  const t = useTranslations("municipality");
  const { data, isPending, isError, refetch } = useMunicipalitiesList();
  /** The button is gone when the list loads again, so the focus moves to the select. */
  function retry() {
    document.getElementById(id)?.focus();
    void refetch();
  }
  const shownError = isError ? t("loadFailed") : error;

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label ?? t("label")}</FieldLabel>
      <NativeSelect
        id={id}
        aria-invalid={Boolean(shownError)}
        aria-describedby={shownError && `${id}-error`}
        {...select}
      >
        <NativeSelectOption value="">
          {isPending ? t("loading") : (placeholder ?? t("choose"))}
        </NativeSelectOption>
        {data?.map((municipality) => (
          <NativeSelectOption key={municipality.id} value={municipality.id}>
            {municipality.nameKa}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {shownError && <FieldErrorText id={`${id}-error`}>{shownError}</FieldErrorText>}
      {isError && (
        <Button type="button" variant="outline" size="sm" onClick={retry}>
          {t("retry")}
        </Button>
      )}
    </Field>
  );
}
