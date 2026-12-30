"use client";

import { useMunicipalitiesList } from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { FieldErrorText } from "@/components/field-error-text";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

interface MunicipalitySelectProps extends ComponentProps<typeof NativeSelect> {
  id: string;
  error?: string;
}

export function MunicipalitySelect({ id, error, ...select }: MunicipalitySelectProps) {
  const t = useTranslations("municipality");
  const { data, isPending, isError, refetch } = useMunicipalitiesList();
  const shownError = isError ? t("loadFailed") : error;

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("label")}</FieldLabel>
      <NativeSelect
        id={id}
        aria-invalid={Boolean(shownError)}
        aria-describedby={shownError && `${id}-error`}
        {...select}
      >
        <NativeSelectOption value="">{t(isPending ? "loading" : "choose")}</NativeSelectOption>
        {data?.map((municipality) => (
          <NativeSelectOption key={municipality.id} value={municipality.id}>
            {municipality.nameKa}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {shownError && <FieldErrorText id={`${id}-error`}>{shownError}</FieldErrorText>}
      {isError && (
        <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
          {t("retry")}
        </Button>
      )}
    </Field>
  );
}
