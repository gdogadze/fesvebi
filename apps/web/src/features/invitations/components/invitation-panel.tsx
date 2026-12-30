"use client";

import { useInvitationsFind } from "@fesvebi/api-client";
import {
  INVITATION_ALREADY_ACCEPTED,
  INVITATION_EMAIL_MISMATCH,
  INVITATION_EXPIRED,
  INVITATION_NOT_FOUND,
} from "@fesvebi/shared/invitation";
import { SCHOOL_MEMBER_EXISTS } from "@fesvebi/shared/school-members";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LoadFailure } from "@/components/load-failure";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { LOGIN_PATH, withCallback } from "@/features/auth/callback-path";
import { failureOf } from "@/features/auth/failure-of";
import { useSignOut } from "@/features/auth/use-sign-out";
import { apiErrorCode, useApiErrorText } from "@/lib/api-error";
import { authClient } from "@/lib/auth-client";

const SCHOOL_PATH = "/school";
const MAX_RETRIES = 3;

/** Answers that trying again does not change. */
const FINAL_ERRORS: (string | undefined)[] = [
  INVITATION_NOT_FOUND,
  INVITATION_EMAIL_MISMATCH,
  INVITATION_ALREADY_ACCEPTED,
  INVITATION_EXPIRED,
  SCHOOL_MEMBER_EXISTS,
];

const isFinal = (error: unknown) => FINAL_ERRORS.includes(apiErrorCode(error));

/** Shows an invitation to a school and accepts it, once the visitor is signed in. */
export function InvitationPanel({ token }: { token: string }) {
  const t = useTranslations("invitation");
  const { data: session, error, isPending, refetch } = authClient.useSession();
  const loginPath = withCallback(LOGIN_PATH, `/invite/${encodeURIComponent(token)}`);

  function content() {
    if (session) {
      return <Invitation token={token} email={session.user.email} loginPath={loginPath} />;
    }
    if (error) return <LoadFailure message={t("loadFailed")} retry={() => void refetch()} />;
    if (isPending) return <p>{t("loading")}</p>;
    return (
      <>
        <p>{t("signInIntro")}</p>
        <Button asChild size="lg">
          <Link href={loginPath}>{t("signIn")}</Link>
        </Button>
      </>
    );
  }
  return (
    <div aria-live="polite" className="flex flex-col gap-4.5">
      {content()}
    </div>
  );
}

interface InvitationProps {
  token: string;
  email: string;
  /** The login page that leads back to this invitation. */
  loginPath: string;
}

function Invitation({ token, email, loginPath }: InvitationProps) {
  const t = useTranslations();
  const apiErrorText = useApiErrorText();
  const router = useRouter();
  const [isAccepting, setIsAccepting] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const { data, error, refetch } = useInvitationsFind(
    { token },
    { query: { retry: (failures, reason) => !isFinal(reason) && failures < MAX_RETRIES } },
  );

  async function accept() {
    setIsAccepting(true);
    setHasFailed(false);
    const errorCode = await failureOf(
      authClient.organization.acceptInvitation({ invitationId: token }),
    );
    // The button stays disabled while the panel opens.
    if (!errorCode) return router.replace(SCHOOL_PATH);
    // The invitation may have expired or been accepted meanwhile, and then it says so itself.
    await refetch();
    setHasFailed(true);
    setIsAccepting(false);
  }

  if (error && isFinal(error)) {
    const code = apiErrorCode(error);
    return (
      <>
        <Note variant="warning">{apiErrorText(error, t("invitation.loadFailed"))}</Note>
        {code === INVITATION_EMAIL_MISMATCH && (
          <ChangeAccount email={email} onSignedOut={() => router.replace(loginPath)} />
        )}
        {(code === INVITATION_ALREADY_ACCEPTED || code === SCHOOL_MEMBER_EXISTS) && (
          <Button asChild size="lg">
            <Link href={SCHOOL_PATH}>{t("invitation.openPanel")}</Link>
          </Button>
        )}
      </>
    );
  }
  if (!data) {
    if (!error) return <p>{t("invitation.loading")}</p>;
    return (
      <LoadFailure
        message={apiErrorText(error, t("invitation.loadFailed"))}
        retry={() => void refetch()}
      />
    );
  }
  return (
    <>
      <dl className="flex flex-col gap-3 rounded-2xl bg-muted px-5 py-4 wrap-anywhere">
        <div>
          <dt className="text-[15px] text-muted-foreground">{t("invitation.school")}</dt>
          <dd className="text-xl font-bold">{data.schoolName}</dd>
        </div>
        <div>
          <dt className="text-[15px] text-muted-foreground">{t("invitation.role")}</dt>
          <dd className="text-xl font-bold">{t(`schoolRoles.${data.role}`)}</dd>
        </div>
      </dl>
      <p className="wrap-anywhere">{t("invitation.account", { email })}</p>
      <Button size="lg" disabled={isAccepting} onClick={() => void accept()}>
        {t(isAccepting ? "invitation.accepting" : "invitation.accept")}
      </Button>
      {hasFailed && <Note variant="warning">{t("invitation.acceptFailed")}</Note>}
    </>
  );
}

function ChangeAccount({ email, onSignedOut }: { email: string; onSignedOut: () => void }) {
  const t = useTranslations("invitation");
  const { signOut, isPending, hasFailed } = useSignOut(onSignedOut);
  return (
    <>
      <p className="wrap-anywhere">{t("account", { email })}</p>
      <Button variant="outline" size="lg" disabled={isPending} onClick={signOut}>
        {t("changeAccount")}
      </Button>
      {hasFailed && <Note variant="warning">{t("signOutFailed")}</Note>}
    </>
  );
}
