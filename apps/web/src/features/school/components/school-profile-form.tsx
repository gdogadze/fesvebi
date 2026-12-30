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
import { type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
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
  const { errors, isSubmitting, isDirty } = formState;
  const logoUrl = newLogoUrl ?? profile.logoUrl;

  function slugError() {
    if (!errors.slug) return undefined;
    return errors.slug.type === SLUG_UNAVAILABLE ? tErrors(SCHOOL_SLUG_TAKEN) : t("slugInvalid");
  }

  async function submit(changes: SchoolProfileUpdate) {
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
      <Section title={t("publicPage")}>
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
      </Section>
      <Section title={t("logo")}>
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
              onUploadingChange={setIsUploading}
              error={fieldState.error && tErrors(SCHOOL_LOGO_UNUSABLE)}
              disabled={isSubmitting}
              buttonRef={field.ref}
            />
          )}
        />
      </Section>
      <div>
        <Button type="submit" disabled={isSubmitting || isUploading}>
          {t(isSubmitting ? "saving" : "save")}
        </Button>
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

/** Without a new logo the field is not sent, and the school keeps the one it has. */
function formValues({ slug, address, description }: SchoolProfileDtoOutput): SchoolProfileUpdate {
  return { slug, address, description, logoFileId: undefined };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <FieldSet className="min-w-0 gap-4.5 border-t-2 border-foreground pt-6">
      {/* A floating legend is laid out inside the border instead of on it. */}
      <FieldLegend className="float-left mb-0 font-bold data-[variant=legend]:text-[21px]">
        {title}
      </FieldLegend>
      {children}
    </FieldSet>
  );
}
