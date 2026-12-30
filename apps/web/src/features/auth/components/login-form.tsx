"use client";

import { magicLinkRequestSchema } from "@fesvebi/shared/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ActionButton } from "@/components/action-button";
import { FieldErrorText } from "@/components/field-error-text";
import { Note } from "@/components/note";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LOGIN_PATH, withCallback } from "@/features/auth/callback-path";
import { GoogleIcon } from "@/features/auth/components/google-icon";
import { failureOf } from "@/features/auth/failure-of";
import { authClient } from "@/lib/auth-client";

/** Codes that Better Auth returns or puts in the address of the login page. */
const EXPLAINED_ERRORS = ["INVALID_TOKEN", "PROVIDER_NOT_FOUND"] as const;

type Status = { sentTo: string } | { errorCode: string } | null;

export interface LoginFormProps {
  /** Where to go after signing in. */
  callbackPath: string;
  /** Why the previous attempt, for example an expired link, brought the visitor back here. */
  initialError?: string;
}

export function LoginForm({ callbackPath, initialError }: LoginFormProps) {
  const t = useTranslations("login");
  const [status, setStatus] = useState<Status>(initialError ? { errorCode: initialError } : null);
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(magicLinkRequestSchema),
    defaultValues: { email: "" },
  });
  const emailError = formState.errors.email;
  // A live region does not announce what it holds when the page loads, so the field refers to it.
  const emailDescription = [
    emailError && "email-error",
    status && "errorCode" in status && "login-error",
  ]
    .filter(Boolean)
    .join(" ");

  const destination = {
    callbackURL: callbackPath,
    errorCallbackURL: withCallback(LOGIN_PATH, callbackPath),
  };

  useEffect(() => {
    // Back from Google's page can restore this one as it was left, with its buttons blocked.
    const enableRestored = ({ persisted }: PageTransitionEvent) => {
      if (persisted) setPending(null);
    };
    window.addEventListener("pageshow", enableRestored);
    return () => window.removeEventListener("pageshow", enableRestored);
  }, []);

  async function sendLink({ email }: { email: string }) {
    setPending("email");
    setStatus(null);
    const errorCode = await failureOf(authClient.signIn.magicLink({ email, ...destination }));
    setStatus(errorCode ? { errorCode } : { sentTo: email });
    setPending(null);
  }

  async function signInWithGoogle() {
    setPending("google");
    setStatus(null);
    const errorCode = await failureOf(
      authClient.signIn.social({ provider: "google", ...destination }),
    );
    // The buttons stay blocked while the browser opens Google's page.
    if (!errorCode) return;
    setStatus({ errorCode });
    setPending(null);
  }

  return (
    <>
      <p>{t("intro")}</p>
      <form
        noValidate
        className="mt-1 flex flex-col gap-5"
        onSubmit={(event) => void handleSubmit(sendLink)(event)}
      >
        <Field>
          <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailDescription || undefined}
            {...register("email")}
          />
          {emailError && <FieldErrorText id="email-error">{t("emailInvalid")}</FieldErrorText>}
        </Field>
        <div>
          <ActionButton type="submit" size="lg" className="w-full" isBlocked={pending !== null}>
            {pending === "email" ? t("sending") : t("sendLink")}
          </ActionButton>
          <div aria-live="polite">
            {status && (
              <div id={"errorCode" in status ? "login-error" : undefined} className="pt-5">
                <LoginStatus status={status} />
              </div>
            )}
          </div>
        </div>
        <ActionButton
          variant="outline"
          size="lg"
          isBlocked={pending !== null}
          onClick={() => void signInWithGoogle()}
        >
          <GoogleIcon />
          {t("google")}
        </ActionButton>
      </form>
      <Note>{t("accountOptional")}</Note>
    </>
  );
}

function LoginStatus({ status }: { status: NonNullable<Status> }) {
  const t = useTranslations();
  if ("sentTo" in status) {
    return <Note>{t("login.sent", { email: status.sentTo })}</Note>;
  }
  const code = EXPLAINED_ERRORS.find((explained) => explained === status.errorCode);
  return <Note variant="warning">{code ? t(`errors.${code}`) : t("login.failed")}</Note>;
}
