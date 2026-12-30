"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { LoadFailure } from "@/components/load-failure";
import { Note } from "@/components/note";
import { PanelFrame } from "@/components/panel-frame";
import { QueryProvider } from "@/components/query-provider";
import { LOGIN_PATH, withCallback } from "@/features/auth/callback-path";
import { PanelSignOut } from "@/features/auth/components/panel-sign-out";
import { failureOf } from "@/features/auth/failure-of";
import { SchoolChoice } from "@/features/school/components/school-choice";
import { SuspensionNote } from "@/features/school/components/suspension-note";
import { LeaveSchoolContext } from "@/features/school/leave-school";
import { loadSchoolContext } from "@/features/school/load-school-context";
import { authClient } from "@/lib/auth-client";

/** The frame of the school panel. Its pages show only when the session has an active school. */
export function SchoolFrame({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const router = useRouter();
  const [isChoosing, setIsChoosing] = useState(false);
  const [departures, setDepartures] = useState(0);
  const { data, error, refetch } = useQuery({
    queryKey: ["school-context"],
    queryFn: loadSchoolContext,
  });
  const active = data?.active ?? null;
  const isSignedOut = data === null;

  useEffect(() => {
    if (!isSignedOut) return;
    router.replace(withCallback(LOGIN_PATH, location.pathname + location.search));
  }, [isSignedOut, router]);

  // Only after the page is gone: an open dialog would take the focus back.
  useEffect(() => {
    if (departures > 0) document.getElementById("content")?.focus();
  }, [departures]);

  /** For a page on which the user has given up the membership of the active school. */
  async function leave() {
    await refetch();
    router.push("/school");
    setDepartures((count) => count + 1);
  }

  /** Tells whether the session now works with the chosen school. */
  async function choose(organizationId: string): Promise<boolean> {
    if (organizationId !== active?.id) {
      const errorCode = await failureOf(authClient.organization.setActive({ organizationId }));
      const { data: changed } = await refetch();
      if (errorCode || changed?.active?.id !== organizationId) return false;
      // The open page can belong to the previous school.
      if (active) router.push("/school");
    }
    setIsChoosing(false);
    // The list is gone together with the focused button.
    document.getElementById("content")?.focus();
    return true;
  }

  function content() {
    if (!data) {
      if (!error) return null;
      return <LoadFailure message={t("school.loadFailed")} retry={() => void refetch()} />;
    }
    if (data.schools.length === 0) {
      return (
        <>
          <h1 className="text-[32px] leading-tight font-bold">{t("school.title")}</h1>
          <Note variant="warning">{t("school.notMember")}</Note>
        </>
      );
    }
    if (!active || isChoosing) {
      return <SchoolChoice schools={data.schools} activeId={active?.id} onChoose={choose} />;
    }
    // Nothing that was loaded for one school may show in another.
    return (
      <QueryProvider key={active.id}>
        <SuspensionNote />
        <LeaveSchoolContext value={leave}>{children}</LeaveSchoolContext>
      </QueryProvider>
    );
  }

  const isLoading = !data && !error;
  return (
    <PanelFrame
      title={active?.name ?? t("school.title")}
      subtitle={active ? t(`schoolRoles.${active.role}`) : undefined}
      action={
        active && data && data.schools.length > 1
          ? { label: t("school.change"), onClick: () => setIsChoosing(true) }
          : undefined
      }
      // The ticket of each page adds its item.
      items={
        active?.role === "SCHOOL_ADMIN"
          ? [
              { href: "/school/members", label: t("schoolMembers.title") },
              { href: "/school/recipients", label: t("recipients.title") },
              { href: "/school/settings", label: t("schoolProfile.title") },
            ]
          : []
      }
      signOut={<PanelSignOut />}
    >
      <p role="status" className={isLoading ? undefined : "sr-only"}>
        {isLoading && t("school.loading")}
        {active && t("school.active", { name: active.name })}
      </p>
      {content()}
    </PanelFrame>
  );
}
