"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { SignedIn } from "@/features/auth/components/signed-in";
import { LoginForm, type LoginFormProps } from "@/features/auth/components/login-form";
import { isTwoFactorVerified } from "@/features/auth/is-two-factor-verified";
import { authClient } from "@/lib/auth-client";

/** The form shows at once, also while the API wakes up; it gives way if there is a session. */
export function LoginPanel({ callbackPath, initialError }: LoginFormProps) {
  const t = useTranslations("login");
  const { data } = authClient.useSession();
  // The client keeps the old session when it cannot reload it after a sign-out.
  const [endedSessionId, setEndedSessionId] = useState<string | null>(null);
  const session = data?.session.id === endedSessionId ? null : data;
  const title = session ? t("signedInTitle") : t("title");
  const headingRef = useFocusOnChange(title);

  return (
    <>
      <h1
        key={title}
        ref={headingRef}
        tabIndex={-1}
        className="text-4xl leading-[1.15] font-bold tracking-[-0.01em] outline-none"
      >
        {title}
      </h1>
      {session ? (
        <SignedIn
          email={session.user.email}
          operator={
            session.user.platformRole === "OPERATOR"
              ? { isVerified: isTwoFactorVerified(session) }
              : undefined
          }
          onSignedOut={() => setEndedSessionId(session.session.id)}
        />
      ) : (
        <LoginForm
          callbackPath={callbackPath}
          initialError={endedSessionId ? undefined : initialError}
        />
      )}
    </>
  );
}

/** Focuses the heading when the view under it changes, so that the change is announced. */
function useFocusOnChange(title: string) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownTitle = useRef(title);
  useEffect(() => {
    if (shownTitle.current === title) return;
    shownTitle.current = title;
    headingRef.current?.focus();
  }, [title]);
  return headingRef;
}
