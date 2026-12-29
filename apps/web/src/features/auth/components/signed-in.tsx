"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

interface SignedInProps {
  email: string;
  onSignedOut: () => void;
}

export function SignedIn({ email, onSignedOut }: SignedInProps) {
  const t = useTranslations("login");
  const [isPending, setIsPending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function signOut() {
    setIsPending(true);
    setHasFailed(false);
    const isSignedOut = await authClient.signOut().then(
      ({ error }) => !error,
      () => false,
    );
    // The button stays disabled: the login form takes the place of this component.
    if (isSignedOut) return onSignedOut();
    setHasFailed(true);
    setIsPending(false);
  }

  return (
    <>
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
