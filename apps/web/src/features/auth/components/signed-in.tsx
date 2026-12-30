"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { TWO_FACTOR_PATH } from "@/features/auth/callback-path";
import { authClient } from "@/lib/auth-client";

interface SignedInProps {
  email: string;
  /** An operator whose session has not passed 2FA yet. */
  needsTwoFactor: boolean;
  onSignedOut: () => void;
}

export function SignedIn({ email, needsTwoFactor, onSignedOut }: SignedInProps) {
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
      {needsTwoFactor && (
        <Button asChild size="lg">
          <Link href={TWO_FACTOR_PATH}>{t("twoFactor")}</Link>
        </Button>
      )}
      <Button variant="outline" size="lg" disabled={isPending} onClick={() => void signOut()}>
        {t("signOut")}
      </Button>
      <div aria-live="polite">
        {hasFailed && <Note variant="warning">{t("signOutFailed")}</Note>}
      </div>
    </>
  );
}
