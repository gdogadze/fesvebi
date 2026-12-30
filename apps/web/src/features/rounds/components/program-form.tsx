"use client";

import {
  type ProgramDetailDtoOutput,
  schoolProgramsCreate,
  schoolProgramsUpdate,
} from "@fesvebi/api-client";
import { programSchema } from "@fesvebi/shared/program";
import { slugFromName } from "@fesvebi/shared/school-slug";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { TextareaField } from "@/components/textarea-field";
import { useApiErrorText } from "@/lib/api-error";
import { focusOnMount } from "@/lib/focus-on-mount";

/** Nobody sees the slug yet, so the title gives it once and the form does not ask for it. */
const programTextsSchema = programSchema.omit({ slug: true });
type ProgramTexts = z.infer<typeof programTextsSchema>;

const { title, description } = programTextsSchema.shape;

interface ProgramFormProps {
  /** The program to change. Without it the form creates one. */
  program?: ProgramDetailDtoOutput;
  onSaved: (program: ProgramDetailDtoOutput) => void;
  /** Without it the form cannot be closed: a school needs a program first. */
  onCancel?: () => void;
}

export function ProgramForm({ program, onSaved, onCancel }: ProgramFormProps) {
  const t = useTranslations("rounds.program");
  const tPanel = useTranslations("panel");
  const apiErrorText = useApiErrorText();
  const [failure, setFailure] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(programTextsSchema),
    defaultValues: { title: program?.title ?? "", description: program?.description ?? "" },
  });
  const { errors, isSubmitting } = formState;

  async function submit(texts: ProgramTexts) {
    setFailure(null);
    try {
      onSaved(
        await (program
          ? schoolProgramsUpdate(program.id, texts)
          : schoolProgramsCreate({ ...texts, slug: slugFromName(texts.title) })),
      );
    } catch (error) {
      setFailure(apiErrorText(error, t("saveFailed")));
    }
  }

  return (
    <form
      noValidate
      aria-labelledby="program-form-title"
      className="flex max-w-160 flex-col gap-5"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <h2
        id="program-form-title"
        // Only when it takes the place of the list, not when the page opens with it.
        ref={program ? focusOnMount : undefined}
        tabIndex={-1}
        className="text-2xl leading-tight font-bold outline-none"
      >
        {t(program ? "editTitle" : "createTitle")}
      </h2>
      {!program && <p>{t("intro")}</p>}
      <Note variant="warning">{t("public")}</Note>
      <TextField
        id="title"
        label={t("title")}
        error={errors.title && t("titleInvalid")}
        autoComplete="off"
        maxLength={title.maxLength ?? undefined}
        {...register("title")}
      />
      <TextareaField
        id="description"
        label={t("description")}
        error={errors.description && t("descriptionInvalid")}
        maxLength={description.maxLength ?? undefined}
        {...register("description")}
      />
      <div>
        <div className="flex flex-wrap gap-3.5">
          <ActionButton type="submit" isBlocked={isSubmitting}>
            {t(isSubmitting ? "saving" : program ? "save" : "create")}
          </ActionButton>
          {onCancel && (
            <ActionButton variant="outline" isBlocked={isSubmitting} onClick={onCancel}>
              {tPanel("back")}
            </ActionButton>
          )}
        </div>
        <div aria-live="polite">
          {failure && (
            <div className="pt-5">
              <Note variant="warning">{failure}</Note>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
