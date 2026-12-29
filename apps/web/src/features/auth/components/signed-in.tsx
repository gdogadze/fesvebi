"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function SignedIn({ email }: { email: string }) {
  const t = useTranslations("login");
  const [isPending, setIsPending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function signOut() {
    setIsPending(true);
    setHasFailed(false);
    // After a success the session is gone and the login form takes the place of this component.
    const isSignedOut = await authClient.signOut().then(
      ({ error }) => !error,
      () => false,
    );
    setHasFailed(!isSignedOut);
    setIsPending(false);
  }

  return (
    <>
      <h1 className="text-4xl leading-[1.15] font-bold tracking-[-0.01em]">{t("signedInTitle")}</h1>
      <p className="wrap-anywhere">{t("signedInAs", { email })}</p>
      <Button variant="outline" size="lg" disabled={isPending} onClick={() => void signOut()}>
        {t("signOut")}
      </Button>
      <div aria-live="polite">
        {hasFailed && <Note variant="warning">{t("signOutFailed")}</Note>}
      </div>
    </>
  );
}
