"use client";

import { passwordSignInSchema, TOO_MANY_PASSWORD_ATTEMPTS } from "@fesvebi/shared/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ActionButton } from "@/components/action-button";
import { FieldErrorText } from "@/components/field-error-text";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  FORGOT_PASSWORD_PATH,
  LOGIN_PATH,
  REGISTER_PATH,
  withCallback,
} from "@/features/auth/callback-path";
import { AuthLink } from "@/features/auth/components/auth-link";
import { GoogleIcon } from "@/features/auth/components/google-icon";
import { TwoFactorCheck } from "@/features/auth/components/two-factor-check";
import { failureOf } from "@/features/auth/failure-of";
import { authClient } from "@/lib/auth-client";
import { focusOnMount } from "@/lib/focus-on-mount";

/** Codes that Better Auth returns or puts in the address of the login page. */
const EXPLAINED_ERRORS = [
  "INVALID_TOKEN",
  "TOKEN_EXPIRED",
  "PROVIDER_NOT_FOUND",
  "INVALID_EMAIL_OR_PASSWORD",
  "EMAIL_NOT_VERIFIED",
  TOO_MANY_PASSWORD_ATTEMPTS,
  "account_not_linked",
] as const;

type Status = { sentTo: string } | { errorCode: string } | null;

export interface LoginFormProps {
  /** Where to go after signing in. */
  callbackPath: string;
  /** Why the previous attempt, for example an expired link, brought the visitor back here. */
  initialError?: string;
}

export function LoginForm({ callbackPath, initialError }: LoginFormProps) {
  const t = useTranslations("login");
  const router = useRouter();
  const [status, setStatus] = useState<Status>(initialError ? { errorCode: initialError } : null);
  const [pending, setPending] = useState<"password" | "link" | "google" | null>(null);
  const [needsCode, setNeedsCode] = useState(false);
  /** The user came back from the code, so the button that had the focus is gone. */
  const [isRestarted, setIsRestarted] = useState(false);
  const { register, handleSubmit, trigger, getValues, resetField, formState } = useForm({
    resolver: zodResolver(passwordSignInSchema),
    defaultValues: { email: "", password: "" },
  });
  const { email: emailError, password: passwordError } = formState.errors;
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

  async function signInWithPassword(credentials: { email: string; password: string }) {
    setPending("password");
    setStatus(null);
    let isCodeNeeded = false;
    const errorCode = await failureOf(
      // The confirmation link, if one has to be sent, also leads to `callbackURL`. After a
      // successful sign-in the client opens it itself.
      authClient.signIn.email({ ...credentials, callbackURL: callbackPath }).then((result) => {
        isCodeNeeded = Boolean(result.data && "twoFactorRedirect" in result.data);
        return result;
      }),
    );
    // The buttons stay blocked while the browser opens the next page.
    if (!errorCode && !isCodeNeeded) return;
    if (errorCode) setStatus({ errorCode });
    else {
      resetField("password");
      setNeedsCode(true);
    }
    setPending(null);
  }

  async function sendLink() {
    if (!(await trigger("email", { shouldFocus: true }))) return;
    const email = getValues("email");
    setPending("link");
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

  function startAgain() {
    setIsRestarted(true);
    setNeedsCode(false);
  }

  if (needsCode) {
    return (
      <div ref={focusOnMount} tabIndex={-1} className="flex flex-col gap-4.5 outline-none">
        <TwoFactorCheck onPassed={() => router.replace(callbackPath)} />
        <Button variant="link" className="self-start px-0" onClick={startAgain}>
          {t("twoFactorBack")}
        </Button>
      </div>
    );
  }
  return (
    <>
      <form
        ref={isRestarted ? focusOnMount : undefined}
        tabIndex={isRestarted ? -1 : undefined}
        noValidate
        className="mt-1 flex flex-col gap-5 outline-none"
        onSubmit={(event) => void handleSubmit(signInWithPassword)(event)}
      >
        <Field>
          <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailDescription || undefined}
            {...register("email")}
          />
          {emailError && <FieldErrorText id="email-error">{t("emailInvalid")}</FieldErrorText>}
        </Field>
        <div className="flex flex-col gap-1.5">
          <TextField
            id="password"
            type="password"
            autoComplete="current-password"
            label={t("password")}
            error={passwordError && t("passwordMissing")}
            {...register("password")}
          />
          <AuthLink path={FORGOT_PASSWORD_PATH} callbackPath={callbackPath}>
            {t("forgotPassword")}
          </AuthLink>
        </div>
        <div>
          <ActionButton type="submit" size="lg" className="w-full" isBlocked={pending !== null}>
            {t(pending === "password" ? "submitting" : "submit")}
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
        <ActionButton
          variant="outline"
          size="lg"
          isBlocked={pending !== null}
          onClick={() => void sendLink()}
        >
          {t(pending === "link" ? "sending" : "sendLink")}
        </ActionButton>
      </form>
      <AuthLink path={REGISTER_PATH} callbackPath={callbackPath}>
        {t("register")}
      </AuthLink>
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
