"use client";

import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { TwoFactorCodeForm } from "@/features/auth/components/two-factor-code-form";
import { authClient } from "@/lib/auth-client";

interface Secrets {
  totpUri: string;
  backupCodes: string[];
}

export function TwoFactorSetup({ onPassed }: { onPassed: () => void }) {
  const t = useTranslations("twoFactor");
  const [secrets, setSecrets] = useState<Secrets | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function start() {
    setIsPending(true);
    setHasFailed(false);
    const created = await createSecrets();
    setSecrets(created);
    setHasFailed(!created);
    setIsPending(false);
  }

  if (secrets) return <SetupSteps {...secrets} onPassed={onPassed} />;
  return (
    <>
      <p>{t("setupIntro")}</p>
      <ActionButton size="lg" isBlocked={isPending} onClick={() => void start()}>
        {t(isPending ? "starting" : "start")}
      </ActionButton>
      <div aria-live="polite">{hasFailed && <Note variant="warning">{t("startFailed")}</Note>}</div>
    </>
  );
}

/** 2FA is still off after this: the first correct code turns it on. */
async function createSecrets(): Promise<Secrets | null> {
  try {
    const { data } = await authClient.twoFactor.enable({});
    if (!data || !("totpURI" in data)) return null;
    return { totpUri: data.totpURI, backupCodes: data.backupCodes };
  } catch {
    return null;
  }
}

function SetupSteps({ totpUri, backupCodes, onPassed }: Secrets & { onPassed: () => void }) {
  const t = useTranslations("twoFactor");
  const listRef = useRef<HTMLOListElement>(null);
  // The button that opened the steps is gone, so the focus moves on to them.
  useEffect(() => listRef.current?.focus(), []);

  return (
    <ol ref={listRef} tabIndex={-1} className="flex flex-col gap-8 outline-none">
      <Step title={t("scanTitle")}>
        <p>{t("scan")}</p>
        <div className="w-fit rounded-xl border p-4">
          <QRCodeSVG
            value={totpUri}
            title={t("qrTitle")}
            size={200}
            bgColor="transparent"
            fgColor="currentColor"
          />
        </div>
        <dl>
          <dt className="text-base font-semibold">{t("key")}</dt>
          <dd className="wrap-anywhere select-all">
            {new URL(totpUri).searchParams.get("secret")}
          </dd>
        </dl>
      </Step>
      <Step title={t("saveTitle")}>
        <p>{t("save")}</p>
        {/* The typeface of the site draws a capital I and a small l alike. */}
        <ul className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-muted px-4 py-3.5 font-mono">
          {backupCodes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
      </Step>
      <Step title={t("confirmTitle")}>
        <TwoFactorCodeForm kind="totp" onPassed={onPassed} />
      </Step>
    </ol>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </li>
  );
}
