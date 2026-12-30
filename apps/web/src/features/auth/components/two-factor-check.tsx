"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TwoFactorCodeForm } from "@/features/auth/components/two-factor-code-form";

/** Asks for a code from the app, or for a backup code instead. */
export function TwoFactorCheck({ onPassed }: { onPassed: () => void }) {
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
