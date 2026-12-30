"use client";

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordSignUpSchema,
} from "@fesvebi/shared/auth";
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

/** Creates an account, which opens with the link that is sent to the address. */
export function RegisterForm({ callbackPath }: { callbackPath: string }) {
  const t = useTranslations();
  const [result, setResult] = useState<{ sentTo: string } | "failed" | null>(null);
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(passwordSignUpSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = formState;

  async function submit({ email, password }: { email: string; password: string }) {
    setResult(null);
    const failure = await failureOf(
      // Better Auth requires a name, but nobody has one here.
      authClient.signUp.email({ name: "", email, password, callbackURL: callbackPath }),
    );
    setResult(failure ? "failed" : { sentTo: email });
  }

  return (
    <>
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
        <TextField
          id="password"
          type="password"
          autoComplete="new-password"
          label={t("login.password")}
          hint={t("register.passwordHint", { min: PASSWORD_MIN_LENGTH })}
          error={
            errors.password &&
            t("register.passwordInvalid", { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH })
          }
          {...register("password")}
        />
        <div>
          <ActionButton type="submit" size="lg" className="w-full" isBlocked={isSubmitting}>
            {t(isSubmitting ? "register.submitting" : "register.submit")}
          </ActionButton>
          <div aria-live="polite">
            {result && (
              <div className="pt-5">
                {result === "failed" ? (
                  <Note variant="warning">{t("register.failed")}</Note>
                ) : (
                  <Note>{t("register.sent", { email: result.sentTo })}</Note>
                )}
              </div>
            )}
          </div>
        </div>
      </form>
      <AuthLink path={LOGIN_PATH} callbackPath={callbackPath}>
        {t("register.signIn")}
      </AuthLink>
    </>
  );
}
