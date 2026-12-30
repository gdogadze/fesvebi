"use client";

import { newPasswordSchema, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@fesvebi/shared/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { FORGOT_PASSWORD_PATH, LOGIN_PATH, withCallback } from "@/features/auth/callback-path";
import { failureOf } from "@/features/auth/failure-of";
import { authClient } from "@/lib/auth-client";
import { focusOnMount } from "@/lib/focus-on-mount";

interface ResetPasswordFormProps {
  /** From the link in the email. */
  token: string | undefined;
  callbackPath: string;
}

export function ResetPasswordForm({ token, callbackPath }: ResetPasswordFormProps) {
  const t = useTranslations();
  const [outcome, setOutcome] = useState<"done" | "linkUnusable" | "failed" | null>(
    token ? null : "linkUnusable",
  );
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: "" },
  });
  const { errors, isSubmitting } = formState;

  async function submit({ password }: { password: string }) {
    setOutcome(null);
    const failure = await failureOf(authClient.resetPassword({ newPassword: password, token }));
    if (!failure) setOutcome("done");
    else setOutcome(failure === "INVALID_TOKEN" ? "linkUnusable" : "failed");
  }

  if (outcome === "done" || outcome === "linkUnusable") {
    const isDone = outcome === "done";
    return (
      <div
        // A page that opens with it keeps the focus where the browser puts it.
        ref={token ? focusOnMount : undefined}
        tabIndex={-1}
        className="flex flex-col gap-4.5 outline-none"
      >
        <Note variant={isDone ? "info" : "warning"}>
          {t(isDone ? "resetPassword.done" : "errors.INVALID_TOKEN")}
        </Note>
        <Button asChild size="lg">
          <Link href={withCallback(isDone ? LOGIN_PATH : FORGOT_PASSWORD_PATH, callbackPath)}>
            {t(isDone ? "resetPassword.signIn" : "resetPassword.newLink")}
          </Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <form
        noValidate
        className="mt-1 flex flex-col gap-5"
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <TextField
          id="password"
          type="password"
          autoComplete="new-password"
          label={t("resetPassword.password")}
          hint={t("register.passwordHint", { min: PASSWORD_MIN_LENGTH })}
          error={
            errors.password &&
            t("register.passwordInvalid", { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH })
          }
          {...register("password")}
        />
        <ActionButton type="submit" size="lg" isBlocked={isSubmitting}>
          {t(isSubmitting ? "resetPassword.submitting" : "resetPassword.submit")}
        </ActionButton>
      </form>
      <div aria-live="polite">
        {outcome === "failed" && <Note variant="warning">{t("resetPassword.failed")}</Note>}
      </div>
    </>
  );
}
