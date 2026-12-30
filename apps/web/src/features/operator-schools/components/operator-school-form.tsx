"use client";

import { type OperatorSchoolDetailDtoOutput, useOperatorSchoolsUpdate } from "@fesvebi/api-client";
import { operatorSchoolUpdateSchema } from "@fesvebi/shared/operator-school";
import { SCHOOL_ALREADY_EXISTS } from "@fesvebi/shared/school";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { MunicipalitySelect } from "@/features/onboarding/components/municipality-select";
import { apiErrorCode, useApiErrorText } from "@/lib/api-error";

type OperatorSchoolUpdate = z.infer<typeof operatorSchoolUpdateSchema>;

const { name: schoolName } = operatorSchoolUpdateSchema.shape;

interface OperatorSchoolFormProps {
  school: OperatorSchoolDetailDtoOutput;
  onSaved: (school: OperatorSchoolDetailDtoOutput) => void;
}

/** Corrects what was checked with the authorization letter. */
export function OperatorSchoolForm({ school, onSaved }: OperatorSchoolFormProps) {
  const t = useTranslations("operatorSchools");
  const tErrors = useTranslations("errors");
  const apiErrorText = useApiErrorText();
  const update = useOperatorSchoolsUpdate();
  const [isSaved, setIsSaved] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { register, control, handleSubmit, setError, reset, formState } = useForm({
    resolver: zodResolver(operatorSchoolUpdateSchema),
    defaultValues: formValues(school),
  });
  const { errors, isSubmitting, isDirty } = formState;

  function errorOf(field: keyof OperatorSchoolUpdate) {
    const error = errors[field];
    if (!error) return undefined;
    return error.type === SCHOOL_ALREADY_EXISTS
      ? tErrors(SCHOOL_ALREADY_EXISTS)
      : t(`invalid.${field}`);
  }

  async function submit(changes: OperatorSchoolUpdate) {
    setIsSaved(false);
    setFailure(null);
    try {
      const saved = await update.mutateAsync({ id: school.id, data: changes });
      onSaved(saved);
      reset(formValues(saved));
      setIsSaved(true);
    } catch (error) {
      if (apiErrorCode(error) === SCHOOL_ALREADY_EXISTS) {
        setError("registryCode", { type: SCHOOL_ALREADY_EXISTS }, { shouldFocus: true });
      } else {
        setFailure(apiErrorText(error, t("saveFailed")));
      }
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4.5"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <TextField
        id="school-name"
        label={t("name")}
        hint={t("nameHint")}
        error={errorOf("name")}
        autoComplete="off"
        maxLength={schoolName.unwrap().maxLength ?? undefined}
        {...register("name")}
      />
      <TextField
        id="registry-code"
        label={t("registryCode")}
        error={errorOf("registryCode")}
        inputMode="numeric"
        autoComplete="off"
        {...register("registryCode")}
      />
      {/* Controlled: the options arrive later, and only then can the select show its value. */}
      <Controller
        control={control}
        name="municipalityId"
        render={({ field: { value, ...field } }) => (
          <MunicipalitySelect
            id="municipality"
            error={errorOf("municipalityId")}
            value={value ?? ""}
            {...field}
          />
        )}
      />
      <div>
        <ActionButton type="submit" isBlocked={isSubmitting}>
          {t(isSubmitting ? "saving" : "save")}
        </ActionButton>
        <div aria-live="polite">
          {failure && (
            <div className="pt-5">
              <Note variant="warning">{failure}</Note>
            </div>
          )}
          {isSaved && !isDirty && (
            <div className="pt-5">
              <Note>{t("saved")}</Note>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}

function formValues({
  name,
  registryCode,
  municipality,
}: OperatorSchoolDetailDtoOutput): OperatorSchoolUpdate {
  return { name, registryCode, municipalityId: municipality.id };
}
