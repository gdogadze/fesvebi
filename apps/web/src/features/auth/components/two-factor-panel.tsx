"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { LOGIN_PATH, TWO_FACTOR_PATH, withCallback } from "@/features/auth/callback-path";
import { TwoFactorCodeForm } from "@/features/auth/components/two-factor-code-form";
import { TwoFactorSetup } from "@/features/auth/components/two-factor-setup";
import { isTwoFactorVerified } from "@/features/auth/is-two-factor-verified";
import { authClient } from "@/lib/auth-client";

interface TwoFactorPanelProps {
  /** Where to go once the session has passed 2FA. */
  callbackPath: string;
}

/** Turns 2FA on for an operator who does not have it yet, and asks the others for a code. */
export function TwoFactorPanel({ callbackPath }: TwoFactorPanelProps) {
  const t = useTranslations();
  const router = useRouter();
  const { data, error, isPending, refetch } = authClient.useSession();
  const [hasPassed, setHasPassed] = useState(false);
  const isVerified = data !== null && isTwoFactorVerified(data);
  const isSignedOut = !data && !isPending && !error;

  let nextPath: string | null = null;
  if (hasPassed || isVerified) nextPath = callbackPath;
  else if (isSignedOut) {
    nextPath = withCallback(LOGIN_PATH, withCallback(TWO_FACTOR_PATH, callbackPath));
  }
  useEffect(() => {
    if (nextPath) router.replace(nextPath);
  }, [nextPath, router]);

  if (!data && error) {
    return (
      <>
        <div role="alert">
          <Note variant="warning">{t("twoFactor.loadFailed")}</Note>
        </div>
        <Button size="lg" onClick={() => void refetch()}>
          {t("twoFactor.retry")}
        </Button>
      </>
    );
  }
  if (!data || nextPath) return <p role="status">{t("twoFactor.loading")}</p>;
  if (data.user.platformRole !== "OPERATOR") {
    return <Note variant="warning">{t("errors.FORBIDDEN")}</Note>;
  }
  const onPassed = () => setHasPassed(true);
  return data.user.twoFactorEnabled ? (
    <TwoFactorCheck onPassed={onPassed} />
  ) : (
    <TwoFactorSetup onPassed={onPassed} />
  );
}

function TwoFactorCheck({ onPassed }: { onPassed: () => void }) {
  const t = useTranslations("twoFactor");
  const [kind, setKind] = useState<"totp" | "backup">("totp");
  const isTotp = kind === "totp";
  return (
    <>
      <p>{t(isTotp ? "totpIntro" : "backupIntro")}</p>
      <TwoFactorCodeForm key={kind} kind={kind} onPassed={onPassed} />
      <Button variant="outline" size="lg" onClick={() => setKind(isTotp ? "backup" : "totp")}>
        {t(isTotp ? "useBackup" : "useTotp")}
      </Button>
    </>
  );
}
