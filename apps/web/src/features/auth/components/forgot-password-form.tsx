"use client";

import { emailRequestSchema } from "@fesvebi/shared/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { LOGIN_PATH } from "@/features/auth/callback-path";
import { AuthLink } from "@/features/auth/components/auth-link";
import { failureOf } from "@/features/auth/failure-of";
import { authClient } from "@/lib/auth-client";

/** Sends a link for a new password, also to a user who never had one. */
export function ForgotPasswordForm({ callbackPath }: { callbackPath: string }) {
  const t = useTranslations();
  const [result, setResult] = useState<{ sentTo: string } | "failed" | null>(null);
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(emailRequestSchema),
    defaultValues: { email: "" },
  });
  const { errors, isSubmitting } = formState;

  async function submit({ email }: { email: string }) {
    setResult(null);
    const failure = await failureOf(
      authClient.requestPasswordReset({ email, redirectTo: callbackPath }),
    );
    setResult(failure ? "failed" : { sentTo: email });
  }

  return (
    <>
      <p>{t("forgotPassword.intro")}</p>
      <form
        noValidate
        className="mt-1 flex flex-col gap-5"
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <TextField
          id="email"
          type="email"
          autoComplete="username"
          label={t("login.email")}
          error={errors.email && t("login.emailInvalid")}
          {...register("email")}
        />
        <div>
          <ActionButton type="submit" size="lg" className="w-full" isBlocked={isSubmitting}>
            {t(isSubmitting ? "forgotPassword.submitting" : "forgotPassword.submit")}
          </ActionButton>
          <div aria-live="polite">
            {result && (
              <div className="pt-5">
                {result === "failed" ? (
                  <Note variant="warning">{t("forgotPassword.failed")}</Note>
                ) : (
                  <Note>{t("forgotPassword.sent", { email: result.sentTo })}</Note>
                )}
              </div>
            )}
          </div>
        </div>
      </form>
      <AuthLink path={LOGIN_PATH} callbackPath={callbackPath}>
        {t("forgotPassword.signIn")}
      </AuthLink>
    </>
  );
}
