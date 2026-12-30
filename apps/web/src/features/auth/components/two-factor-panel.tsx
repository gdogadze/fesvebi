"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { LoadFailure } from "@/components/load-failure";
import { Note } from "@/components/note";
import { LOGIN_PATH, TWO_FACTOR_PATH, withCallback } from "@/features/auth/callback-path";
import { TwoFactorCheck } from "@/features/auth/components/two-factor-check";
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
      <LoadFailure
        error={error}
        fallback={t("twoFactor.loadFailed")}
        retry={() => void refetch()}
      />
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
