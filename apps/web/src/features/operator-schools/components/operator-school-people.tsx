"use client";

import {
  type OperatorSchoolDetailDtoOutput,
  useOperatorSchoolsCancelInvitation,
  useOperatorSchoolsInvite,
} from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { DetailSection } from "@/features/operator-schools/components/detail-section";
import { SchoolInvitationForm } from "@/features/school/components/school-invitation-form";
import { useApiErrorText } from "@/lib/api-error";
import { useFormatDay } from "@/lib/format-day";

type Invitation = OperatorSchoolDetailDtoOutput["invitations"][number];

interface OperatorSchoolPeopleProps {
  school: OperatorSchoolDetailDtoOutput;
  /** Loads the school again. */
  onChanged: () => Promise<unknown>;
}

/** The members of a school and its invitations. The operator can only invite an admin. */
export function OperatorSchoolPeople({ school, onChanged }: OperatorSchoolPeopleProps) {
  const { id, members, invitations } = school;
  const t = useTranslations("operatorSchools");
  const tMembers = useTranslations("schoolMembers");
  const tRoles = useTranslations("schoolRoles");
  const apiErrorText = useApiErrorText();
  const formatDay = useFormatDay();
  const invitation = useOperatorSchoolsInvite();
  // Also after a failure: the invitation may have been accepted or cancelled meanwhile.
  const cancellation = useOperatorSchoolsCancelInvitation({ mutation: { onSettled: onChanged } });
  const [outcome, setOutcome] = useState<{ text: string; hasFailed?: boolean } | null>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);

  // The row with the focused button may be gone, so the focus moves to the result.
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus();
  }, [outcome]);

  async function cancel({ id: invitationId, email }: Invitation) {
    try {
      await cancellation.mutateAsync({ id, invitationId });
      setOutcome({ text: tMembers("cancelled", { email }) });
    } catch (error) {
      setOutcome({ text: apiErrorText(error, tMembers("cancelFailed")), hasFailed: true });
    }
  }

  return (
    <>
      <DetailSection id="members-title" title={t("members")}>
        <PeopleList label={t("members")} empty={t("noMembers")}>
          {members.map(({ id: memberId, name, email, role }) => (
            <Person
              key={memberId}
              title={name || email}
              details={name ? [email, tRoles(role)] : [tRoles(role)]}
            />
          ))}
        </PeopleList>
      </DetailSection>
      <DetailSection id="invitations-title" title={tMembers("invitations")}>
        <div ref={outcomeRef} tabIndex={-1} className="outline-none empty:hidden">
          {outcome && <Note variant={outcome.hasFailed ? "warning" : "info"}>{outcome.text}</Note>}
        </div>
        <PeopleList label={tMembers("invitations")} empty={tMembers("noInvitations")}>
          {invitations.map((pending) => (
            <Person
              key={pending.id}
              title={pending.email}
              details={[
                tRoles(pending.role),
                `${tMembers("expires")}: ${formatDay(pending.expiresAt)}`,
              ]}
            >
              <Button
                variant="link"
                size="sm"
                aria-label={tMembers("cancelOf", { email: pending.email })}
                disabled={cancellation.isPending}
                onClick={() => void cancel(pending)}
                className="px-0 underline"
              >
                {tMembers("cancel")}
              </Button>
            </Person>
          ))}
        </PeopleList>
      </DetailSection>
      <DetailSection id="invite-title" title={t("inviteAdmin")}>
        <SchoolInvitationForm
          onlyRole="SCHOOL_ADMIN"
          buttonVariant="outline"
          invite={({ email }) => invitation.mutateAsync({ id, data: { email } })}
          onSent={() => void onChanged()}
        />
      </DetailSection>
    </>
  );
}

interface PeopleListProps {
  label: string;
  /** Stands in for a list without people. */
  empty: string;
  children: ReactNode[];
}

function PeopleList({ label, empty, children }: PeopleListProps) {
  if (children.length === 0) return <p className="text-muted-foreground">{empty}</p>;
  return (
    <ul aria-label={label} className="border-b">
      {children}
    </ul>
  );
}

interface PersonProps {
  title: string;
  details: string[];
  /** The action. */
  children?: ReactNode;
}

function Person({ title, details, children }: PersonProps) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-5 border-t py-3">
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        {details.map((detail) => (
          <p key={detail} className="text-[15px] text-muted-foreground">
            {detail}
          </p>
        ))}
      </div>
      {children}
    </li>
  );
}
