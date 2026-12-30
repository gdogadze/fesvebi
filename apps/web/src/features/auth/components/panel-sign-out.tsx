"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LOGIN_PATH } from "@/features/auth/callback-path";
import { useSignOut } from "@/features/auth/use-sign-out";
import { blockable } from "@/lib/blockable";

/** Ends the session from the menu of a panel. */
export function PanelSignOut() {
  const t = useTranslations("panel");
  const router = useRouter();
  const { signOut, isPending, hasFailed } = useSignOut(() => router.replace(LOGIN_PATH));
  return (
    <>
      <button
        type="button"
        {...blockable(isPending, signOut)}
        className="min-h-11 rounded-md text-base text-muted-foreground underline outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:opacity-50"
      >
        {t("signOut")}
      </button>
      <div aria-live="polite">
        {hasFailed && (
          <p className="flex items-start gap-1.5 text-[15px] font-semibold text-destructive">
            <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
            {t("signOutFailed")}
          </p>
        )}
      </div>
    </>
  );
}
