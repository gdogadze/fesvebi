"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LOGIN_PATH } from "@/features/auth/callback-path";
import { useSignOut } from "@/features/auth/use-sign-out";

/** Ends the session from the menu of a panel. */
export function PanelSignOut() {
  const t = useTranslations("panel");
  const router = useRouter();
  const { signOut, isPending, hasFailed } = useSignOut(() => router.replace(LOGIN_PATH));
  return (
    <>
      <button
        type="button"
        disabled={isPending}
        onClick={signOut}
        className="min-h-11 rounded-md text-base text-muted-foreground underline outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
      >
        {t("signOut")}
      </button>
      <p aria-live="polite" className="text-[15px] text-destructive">
        {hasFailed && t("signOutFailed")}
      </p>
    </>
  );
}
