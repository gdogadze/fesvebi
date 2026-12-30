"use client";

import { backupCodeSchema, totpCodeSchema } from "@fesvebi/shared/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { failureOf } from "@/features/auth/failure-of";
import { authClient } from "@/lib/auth-client";

const KINDS = {
  totp: {
    schema: totpCodeSchema,
    verify: (code: string) => authClient.twoFactor.verifyTotp({ code }),
    label: "totpLabel",
    invalid: "totpInvalid",
    inputMode: "numeric",
  },
  backup: {
    schema: backupCodeSchema,
    verify: (code: string) => authClient.twoFactor.verifyBackupCode({ code }),
    label: "backupLabel",
    invalid: "backupInvalid",
    inputMode: "text",
  },
} as const;

/** Error codes of the API that have their own explanation in `errors`. */
const EXPLAINED_ERRORS: Record<
  string,
  "INVALID_CODE" | "INVALID_BACKUP_CODE" | "ACCOUNT_TEMPORARILY_LOCKED" | "UNAUTHORIZED"
> = {
  INVALID_CODE: "INVALID_CODE",
  INVALID_BACKUP_CODE: "INVALID_BACKUP_CODE",
  ACCOUNT_TEMPORARILY_LOCKED: "ACCOUNT_TEMPORARILY_LOCKED",
  // What Better Auth answers when the session has ended.
  INVALID_TWO_FACTOR_COOKIE: "UNAUTHORIZED",
};

interface TwoFactorCodeFormProps {
  kind: keyof typeof KINDS;
  onPassed: () => void;
}

export function TwoFactorCodeForm({ kind, onPassed }: TwoFactorCodeFormProps) {
  const t = useTranslations();
  const { schema, verify, label, invalid, inputMode } = KINDS[kind];
  const { register, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { code: "" },
  });
  const error = formState.errors.code;

  async function submit({ code }: { code: string }) {
    const failure = await failureOf(verify(code));
    if (!failure) return onPassed();
    const explained = EXPLAINED_ERRORS[failure];
    setError(
      "code",
      { message: explained ? t(`errors.${explained}`) : t("twoFactor.failed") },
      { shouldFocus: true },
    );
  }

  return (
    <form
      noValidate
      className="mt-1 flex flex-col gap-5"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <Field>
        <FieldLabel htmlFor="code">{t(`twoFactor.${label}`)}</FieldLabel>
        <Input
          id="code"
          type="text"
          inputMode={inputMode}
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          className="tabular-nums"
          aria-invalid={Boolean(error)}
          aria-describedby={error && "code-error"}
          {...register("code")}
        />
        {error && (
          <FieldError id="code-error">
            <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
            {/* Errors of the schema have a type, those of the API have a text. */}
            {error.type ? t(`twoFactor.${invalid}`) : error.message}
          </FieldError>
        )}
      </Field>
      <Button type="submit" size="lg" disabled={formState.isSubmitting}>
        {t(formState.isSubmitting ? "twoFactor.confirming" : "twoFactor.confirm")}
      </Button>
    </form>
  );
}
