"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { OPERATOR_PATH, TWO_FACTOR_PATH } from "@/features/auth/callback-path";
import { useSignOut } from "@/features/auth/use-sign-out";

interface SignedInProps {
  email: string;
  /** Given for an operator. The panel opens only after the session has passed 2FA. */
  operator?: { isVerified: boolean };
  onSignedOut: () => void;
}

export function SignedIn({ email, operator, onSignedOut }: SignedInProps) {
  const t = useTranslations("login");
  const { signOut, isPending, hasFailed } = useSignOut(onSignedOut);

  return (
    <>
      <p className="wrap-anywhere">{t("signedInAs", { email })}</p>
      {operator && (
        <Button asChild size="lg">
          {operator.isVerified ? (
            <Link href={OPERATOR_PATH}>{t("operatorPanel")}</Link>
          ) : (
            <Link href={TWO_FACTOR_PATH}>{t("twoFactor")}</Link>
          )}
        </Button>
      )}
      <ActionButton variant="outline" size="lg" isBlocked={isPending} onClick={signOut}>
        {t("signOut")}
      </ActionButton>
      <div aria-live="polite">
        {hasFailed && <Note variant="warning">{t("signOutFailed")}</Note>}
      </div>
    </>
  );
}
