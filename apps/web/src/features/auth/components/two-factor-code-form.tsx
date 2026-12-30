"use client";

import { backupCodeSchema, totpCodeSchema } from "@fesvebi/shared/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { ActionButton } from "@/components/action-button";
import { FieldErrorText } from "@/components/field-error-text";
import { Field, FieldLabel } from "@/components/ui/field";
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
    autoComplete: "one-time-code",
    className: "tabular-nums",
  },
  backup: {
    schema: backupCodeSchema,
    verify: (code: string) => authClient.twoFactor.verifyBackupCode({ code }),
    label: "backupLabel",
    invalid: "backupInvalid",
    inputMode: "text",
    // A phone would offer the code of the app or of a message.
    autoComplete: "off",
    className: "font-mono",
  },
} as const;

/** Error codes of the API that have their own explanation in `errors`. */
const EXPLAINED_ERRORS: Record<
  string,
  | "INVALID_CODE"
  | "INVALID_BACKUP_CODE"
  | "ACCOUNT_TEMPORARILY_LOCKED"
  | "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"
  | "UNAUTHORIZED"
> = {
  INVALID_CODE: "INVALID_CODE",
  INVALID_BACKUP_CODE: "INVALID_BACKUP_CODE",
  ACCOUNT_TEMPORARILY_LOCKED: "ACCOUNT_TEMPORARILY_LOCKED",
  // What Better Auth answers when the session has ended.
  INVALID_TWO_FACTOR_COOKIE: "UNAUTHORIZED",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE",
};

interface TwoFactorCodeFormProps {
  kind: keyof typeof KINDS;
  onPassed: () => void;
}

export function TwoFactorCodeForm({ kind, onPassed }: TwoFactorCodeFormProps) {
  const t = useTranslations();
  const { schema, verify, label, invalid, ...input } = KINDS[kind];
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
          autoCapitalize="none"
          spellCheck={false}
          {...input}
          aria-invalid={Boolean(error)}
          aria-describedby={error && "code-error"}
          {...register("code")}
        />
        {error && (
          <FieldErrorText id="code-error">
            {/* Errors of the schema have a type, those of the API have a text. */}
            {error.type ? t(`twoFactor.${invalid}`) : error.message}
          </FieldErrorText>
        )}
      </Field>
      <ActionButton type="submit" size="lg" isBlocked={formState.isSubmitting}>
        {t(formState.isSubmitting ? "twoFactor.confirming" : "twoFactor.confirm")}
      </ActionButton>
    </form>
  );
}
