"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { TWO_FACTOR_PATH } from "@/features/auth/callback-path";
import { useSignOut } from "@/features/auth/use-sign-out";

interface SignedInProps {
  email: string;
  /** An operator whose session has not passed 2FA yet. */
  needsTwoFactor: boolean;
  onSignedOut: () => void;
}

export function SignedIn({ email, needsTwoFactor, onSignedOut }: SignedInProps) {
  const t = useTranslations("login");
  const { signOut, isPending, hasFailed } = useSignOut(onSignedOut);

  return (
    <>
      <p className="wrap-anywhere">{t("signedInAs", { email })}</p>
      {needsTwoFactor && (
        <Button asChild size="lg">
          <Link href={TWO_FACTOR_PATH}>{t("twoFactor")}</Link>
        </Button>
      )}
      <Button variant="outline" size="lg" disabled={isPending} onClick={signOut}>
        {t("signOut")}
      </Button>
      <div aria-live="polite">
        {hasFailed && <Note variant="warning">{t("signOutFailed")}</Note>}
      </div>
    </>
  );
}
