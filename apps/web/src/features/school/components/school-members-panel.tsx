"use client";

import {
  getSchoolMembersListQueryKey,
  type SchoolMembersDtoOutput,
  schoolMembersCancelInvitation,
  schoolMembersInvite,
  useSchoolMembersList,
} from "@fesvebi/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LoadFailure } from "@/components/load-failure";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { MemberRemoval } from "@/features/school/components/member-removal";
import { PeopleTable } from "@/features/school/components/people-table";
import { SchoolInvitationForm } from "@/features/school/components/school-invitation-form";
import { useLeaveSchool } from "@/features/school/leave-school";
import { useApiErrorText } from "@/lib/api-error";
import { useFormatDay } from "@/lib/format-day";

type Member = SchoolMembersDtoOutput["members"][number];
type Invitation = SchoolMembersDtoOutput["invitations"][number];

/** What came of the last action on a row. */
interface Outcome {
  text: string;
  hasFailed?: boolean;
}

/** The members of the active school and the invitations that wait for an answer. */
export function SchoolMembersPanel() {
  const t = useTranslations("schoolMembers");
  const tRoles = useTranslations("schoolRoles");
  const apiErrorText = useApiErrorText();
  const formatDay = useFormatDay();
  const queryClient = useQueryClient();
  const leaveSchool = useLeaveSchool();
  const { data, error, refetch } = useSchoolMembersList();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);

  // The row with the focused button may be gone, so the focus moves to the result.
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus();
  }, [outcome]);

  /** Takes a row out at once, without waiting for the list to load again. */
  function drop(list: keyof SchoolMembersDtoOutput, id: string) {
    queryClient.setQueryData<SchoolMembersDtoOutput>(
      getSchoolMembersListQueryKey(),
      (current) => current && { ...current, [list]: current[list].filter((row) => row.id !== id) },
    );
  }

  async function finishRemoval({ id, email, isSelf }: Member) {
    if (isSelf) return leaveSchool();
    drop("members", id);
    setOutcome({ text: t("removed", { email }) });
  }

  async function cancel({ id, email }: Invitation) {
    setCancellingId(id);
    try {
      await schoolMembersCancelInvitation(id);
      drop("invitations", id);
      setOutcome({ text: t("cancelled", { email }) });
    } catch (reason) {
      setOutcome({ text: apiErrorText(reason, t("cancelFailed")), hasFailed: true });
      // The invitation may have been accepted or cancelled meanwhile.
      void refetch();
    }
    setCancellingId(null);
  }

  if (!data) {
    if (!error) return <p role="status">{t("loading")}</p>;
    return (
      <LoadFailure message={apiErrorText(error, t("loadFailed"))} retry={() => void refetch()} />
    );
  }
  return (
    <>
      <div ref={outcomeRef} tabIndex={-1} className="outline-none empty:hidden">
        {outcome && <Note variant={outcome.hasFailed ? "warning" : "info"}>{outcome.text}</Note>}
      </div>
      <PeopleTable
        label={t("title")}
        columns={[t("member"), t("role"), t("action")]}
        rows={data.members.map((member) => ({
          id: member.id,
          cells: [
            <MemberName key="name" member={member} />,
            tRoles(member.role),
            <MemberRemoval key="remove" member={member} onRemoved={() => finishRemoval(member)} />,
          ],
        }))}
      />
      <Section id="invitations-title" title={t("invitations")}>
        {data.invitations.length === 0 ? (
          <p className="text-muted-foreground">{t("noInvitations")}</p>
        ) : (
          <PeopleTable
            label={t("invitations")}
            columns={[t("email"), t("role"), t("expires"), t("action")]}
            rows={data.invitations.map((invitation) => ({
              id: invitation.id,
              cells: [
                invitation.email,
                tRoles(invitation.role),
                formatDay(invitation.expiresAt),
                <Button
                  key="cancel"
                  variant="link"
                  size="sm"
                  aria-label={t("cancelOf", { email: invitation.email })}
                  disabled={cancellingId !== null}
                  onClick={() => void cancel(invitation)}
                  className="px-0 underline"
                >
                  {t("cancel")}
                </Button>,
              ],
            }))}
          />
        )}
      </Section>
      <Section id="invite-title" title={t("invite")}>
        <SchoolInvitationForm
          invite={(invitation) => schoolMembersInvite(invitation)}
          onSent={() => void refetch()}
        />
      </Section>
    </>
  );
}

/** Signing in does not ask for a name, so most members have only an address. */
function MemberName({ member: { name, email, isSelf } }: { member: Member }) {
  const t = useTranslations("schoolMembers");
  return (
    <>
      {name && <span className="block">{name}</span>}
      <span className={name ? "font-normal" : undefined}>{email}</span>
      {isSelf && <span className="font-normal text-muted-foreground">{` (${t("self")})`}</span>}
    </>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 pt-3">
      <h2 id={id} className="text-[21px] font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
