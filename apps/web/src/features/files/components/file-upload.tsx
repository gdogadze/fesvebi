"use client";

import { type FilePurpose, filePurposes } from "@fesvebi/shared/files";
import { Check, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ChangeEvent, type Ref, useRef, useState } from "react";
import { FieldErrorText } from "@/components/field-error-text";
import { Field, FieldDescription, FieldTitle } from "@/components/ui/field";
import type { WithTurnstileToken } from "@/components/use-turnstile";
import { uploadFile } from "@/features/files/upload-file";
import { useApiErrorText } from "@/lib/api-error";
import { cn } from "@/lib/utils";

interface FileUploadProps {
  id: string;
  label: string;
  hint: string;
  purpose: FilePurpose;
  /** The ID of the uploaded file, or an empty string. */
  value: string;
  /** `publicUrl` is where a file in the public bucket can be seen, otherwise `null`. */
  onChange: (fileId: string, publicUrl: string | null) => void;
  /** The form cannot be sent while a file is on its way. */
  onUploadingChange: (isUploading: boolean) => void;
  /** What the form has against the value. */
  error?: string;
  disabled?: boolean;
  /** Only for a guest, see `useTurnstile()`. */
  withToken?: WithTurnstileToken;
  /** Receives the focus when the form finds an error. */
  buttonRef?: Ref<HTMLButtonElement>;
}

/** A form field that uploads a file as soon as it is chosen. */
export function FileUpload({
  id,
  label,
  hint,
  purpose,
  value,
  onChange,
  onUploadingChange,
  error,
  disabled = false,
  withToken,
  buttonRef,
}: FileUploadProps) {
  const t = useTranslations("fileUpload");
  const apiErrorText = useApiErrorText();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const isBlocked = disabled || isUploading;
  const shownError = isUploading ? undefined : (failure ?? error);

  async function upload(file: File) {
    const setUploading = (uploading: boolean) => {
      setIsUploading(uploading);
      onUploadingChange(uploading);
    };
    setFileName(file.name);
    setFailure(null);
    setUploading(true);
    onChange("", null);
    try {
      const { id: fileId, publicUrl } = await uploadFile(purpose, file, withToken);
      onChange(fileId, publicUrl);
    } catch (uploadError) {
      setFailure(apiErrorText(uploadError, t("failed")));
    }
    setUploading(false);
  }

  function chooseFile({ target }: ChangeEvent<HTMLInputElement>) {
    const file = target.files?.[0];
    if (file) void upload(file);
    // Otherwise choosing the same file again would not be a change.
    target.value = "";
  }

  return (
    <Field>
      <FieldTitle id={`${id}-label`} className="text-base font-semibold">
        {label}
      </FieldTitle>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={filePurposes[purpose].mimeTypes.join()}
        onChange={chooseFile}
      />
      <div>
        <button
          ref={buttonRef}
          id={id}
          type="button"
          // Not `disabled`, which would drop the focus that comes back from the file dialog.
          aria-disabled={isBlocked}
          aria-labelledby={`${id}-label ${id}`}
          aria-describedby={shownError ? `${id}-error ${id}-hint` : `${id}-hint`}
          onClick={() => {
            if (!isBlocked) inputRef.current?.click();
          }}
          className={cn(
            "flex min-h-24 w-full items-center justify-center gap-2.5 rounded-lg border-2 border-dashed border-input bg-background px-4 font-semibold text-primary outline-none hover:text-primary-hover focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
            shownError && "border-destructive",
          )}
        >
          <Upload aria-hidden="true" className="size-6 shrink-0" />
          {t(value ? "chooseAnother" : "choose")}
        </button>
        <div aria-live="polite" className="text-[15px] wrap-anywhere">
          {isUploading && <p className="pt-1.5">{t("uploading", { name: fileName })}</p>}
          {!isUploading && value && (
            <p className="flex items-start gap-1.5 pt-1.5">
              <Check aria-hidden="true" className="size-5 shrink-0 text-confirmed" />
              {t("uploaded", { name: fileName })}
            </p>
          )}
        </div>
      </div>
      {shownError && <FieldErrorText id={`${id}-error`}>{shownError}</FieldErrorText>}
      <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>
    </Field>
  );
}
