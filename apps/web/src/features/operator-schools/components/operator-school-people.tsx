"use client";

import {
  type OperatorSchoolDetailDtoOutput,
  useOperatorSchoolsCancelInvitation,
  useOperatorSchoolsInvite,
} from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { type Outcome, OutcomeNote } from "@/components/outcome-note";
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
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [invitationResult, setInvitationResult] = useState<Outcome | null>(null);

  /** Only the last action has a note: two of them could contradict each other. */
  function showOutcome(next: Outcome) {
    setInvitationResult(null);
    setOutcome(next);
  }

  function showInvitationResult(next: Outcome | null) {
    setOutcome(null);
    setInvitationResult(next);
    if (next && !next.hasFailed) void onChanged();
  }

  async function cancel({ id: invitationId, email }: Invitation) {
    try {
      await cancellation.mutateAsync({ id, invitationId });
      showOutcome({ text: tMembers("cancelled", { email }) });
    } catch (error) {
      showOutcome({ text: apiErrorText(error, tMembers("cancelFailed")), hasFailed: true });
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
        <OutcomeNote outcome={outcome} />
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
              <ActionButton
                variant="link"
                size="sm"
                aria-label={tMembers("cancelOf", { email: pending.email })}
                isBlocked={cancellation.isPending}
                onClick={() => void cancel(pending)}
                className="px-0 underline"
              >
                {tMembers("cancel")}
              </ActionButton>
            </Person>
          ))}
        </PeopleList>
      </DetailSection>
      <DetailSection id="invite-title" title={t("inviteAdmin")}>
        <SchoolInvitationForm
          onlyRole="SCHOOL_ADMIN"
          buttonVariant="outline"
          invite={({ email }) => invitation.mutateAsync({ id, data: { email } })}
          result={invitationResult}
          onResult={showInvitationResult}
          rowsAbove={invitations.length}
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
