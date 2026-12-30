"use client";

import { type SchoolProfileDtoOutput, schoolProfileUpdate } from "@fesvebi/api-client";
import {
  SCHOOL_LOGO_UNUSABLE,
  SCHOOL_SLUG_TAKEN,
  schoolProfileUpdateSchema,
} from "@fesvebi/shared/school";
import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { FormSection } from "@/components/form-section";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { FileUpload } from "@/features/files/components/file-upload";
import { apiErrorCode, useApiErrorText } from "@/lib/api-error";

type SchoolProfileUpdate = z.infer<typeof schoolProfileUpdateSchema>;

/** The code of Zod for a slug that is well-formed but reserved. The form uses it for a taken one too. */
const SLUG_UNAVAILABLE = "custom";

const { address, description } = schoolProfileUpdateSchema.shape;
const asOptionalText = { setValueAs: (value: string | null) => value?.trim() || null };

interface SchoolProfileFormProps {
  profile: SchoolProfileDtoOutput;
  onSaved: (profile: SchoolProfileDtoOutput) => void;
}

export function SchoolProfileForm({ profile, onSaved }: SchoolProfileFormProps) {
  const t = useTranslations("schoolProfile");
  const tErrors = useTranslations("errors");
  const apiErrorText = useApiErrorText();
  const [newLogoUrl, setNewLogoUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { register, control, handleSubmit, setValue, setError, reset, formState } = useForm({
    resolver: zodResolver(schoolProfileUpdateSchema),
    defaultValues: formValues(profile),
  });
  const { errors, dirtyFields, isSubmitting, isDirty } = formState;
  const logoUrl = newLogoUrl ?? profile.logoUrl;

  function slugError() {
    if (!errors.slug) return undefined;
    return errors.slug.type === SLUG_UNAVAILABLE ? tErrors(SCHOOL_SLUG_TAKEN) : t("slugInvalid");
  }

  /** Only what was changed: the other fields may have newer values from another administrator. */
  async function submit(profileUpdate: SchoolProfileUpdate) {
    const changes = Object.fromEntries(
      Object.entries(profileUpdate).filter(([name]) => name in dirtyFields),
    );
    setIsSaved(false);
    setFailure(null);
    try {
      const saved = await schoolProfileUpdate(changes);
      onSaved(saved);
      reset(formValues(saved));
      setNewLogoUrl(null);
      setIsSaved(true);
    } catch (error) {
      explain(error);
    }
  }

  function explain(error: unknown) {
    switch (apiErrorCode(error)) {
      case SCHOOL_SLUG_TAKEN:
        return setError("slug", { type: SLUG_UNAVAILABLE }, { shouldFocus: true });
      case SCHOOL_LOGO_UNUSABLE:
        setValue("logoFileId", undefined);
        setNewLogoUrl(null);
        return setError("logoFileId", { type: SCHOOL_LOGO_UNUSABLE }, { shouldFocus: true });
      default:
        return setFailure(apiErrorText(error, t("failed")));
    }
  }

  return (
    <form
      noValidate
      className="flex max-w-160 flex-col gap-8"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <FormSection title={t("publicPage")}>
        <TextField
          id="slug"
          label={t("slug")}
          hint={t("slugHint")}
          error={slugError()}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          {...register("slug")}
        />
        <TextField
          id="address"
          label={t("address")}
          autoComplete="off"
          maxLength={address.unwrap().unwrap().maxLength ?? undefined}
          {...register("address", asOptionalText)}
        />
        <Field>
          <FieldLabel htmlFor="description">{t("description")}</FieldLabel>
          <Textarea
            id="description"
            rows={6}
            maxLength={description.unwrap().unwrap().maxLength ?? undefined}
            aria-describedby="description-hint"
            {...register("description", asOptionalText)}
          />
          <FieldDescription id="description-hint">{t("descriptionHint")}</FieldDescription>
        </Field>
      </FormSection>
      <FormSection title={t("logo")}>
        {logoUrl && (
          <Image
            // The storage serves it as it is: its address is not known to the image optimizer.
            unoptimized
            src={logoUrl}
            alt={t("logoAlt")}
            width={120}
            height={120}
            className="size-30 rounded-2xl border object-contain p-2"
          />
        )}
        <Controller
          control={control}
          name="logoFileId"
          render={({ field, fieldState }) => (
            <FileUpload
              id="logo"
              label={t("logoFile")}
              hint={t("logoHint")}
              purpose="SCHOOL_LOGO"
              value={field.value ?? ""}
              onChange={(fileId, publicUrl) => {
                field.onChange(fileId || undefined);
                setNewLogoUrl(publicUrl);
              }}
              onUploadingChange={(uploading) => {
                setIsUploading(uploading);
                setIsSaved(false);
              }}
              error={fieldState.error && tErrors(SCHOOL_LOGO_UNUSABLE)}
              disabled={isSubmitting}
              buttonRef={field.ref}
            />
          )}
        />
      </FormSection>
      <div>
        <ActionButton type="submit" isBlocked={isSubmitting || isUploading}>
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

/** The form does not have the ID of the logo that the school has now. */
function formValues({ slug, address, description }: SchoolProfileDtoOutput): SchoolProfileUpdate {
  return { slug, address, description, logoFileId: undefined };
}
