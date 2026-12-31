"use client";

import {
  type SchoolRoundDto,
  useSchoolProgramsList,
  useSchoolRoundsList,
} from "@fesvebi/api-client";
import { isOperationAllowed } from "@fesvebi/shared/rounds/financial-operations";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { type Outcome, OutcomeNote } from "@/components/outcome-note";
import { TextLink } from "@/components/text-link";
import { RoundActions } from "@/features/rounds/components/round-actions";
import { RoundProgress } from "@/features/rounds/components/round-progress";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { RoundsPending } from "@/features/rounds/components/rounds-pending";
import { useStoreRound } from "@/features/rounds/use-store-round";
import { useSchoolRole } from "@/features/school/school-role";
import { donationsPathOf } from "@/features/school-pledges/round-of-donations";

/** The page of `school-round`: how far a round has come, and what can be done with it now. */
export function SchoolRoundPanel({ id }: { id: string }) {
  const t = useTranslations("rounds");
  const tPledges = useTranslations("schoolPledges");
  const role = useSchoolRole();
  const programs = useSchoolProgramsList();
  const rounds = useSchoolRoundsList();
  const storeRound = useStoreRound();
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  function showChanged(changed: SchoolRoundDto) {
    storeRound(changed);
    setOutcome({ text: t("moved", { status: t(`statuses.${changed.status}`) }) });
  }

  const back = <TextLink href="/school/rounds">{t("title")}</TextLink>;
  /** Until there is a round whose name can be the title. */
  const title = <h1 className="text-[32px] leading-tight font-bold">{t("roundTitle")}</h1>;

  if (!programs.data || !rounds.data) {
    return (
      <>
        {back}
        {title}
        <RoundsPending programs={programs} rounds={rounds} />
      </>
    );
  }

  const [program] = programs.data;
  const round = rounds.data.find((other) => other.id === id);
  if (!program || !round) {
    return (
      <>
        {back}
        {title}
        <Note variant="warning">{t("notFound")}</Note>
      </>
    );
  }

  const { status, number } = round;
  return (
    <>
      <div className="flex flex-col gap-2">
        {back}
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-[32px] leading-tight font-bold wrap-anywhere">
            {t("fullName", { program: program.title, number })}
          </h1>
          <RoundStatusBadge status={status} />
        </div>
      </div>
      <OutcomeNote outcome={outcome} />
      {role === "SCHOOL_ACCOUNTANT" && isOperationAllowed("confirmDonation", status) && (
        <TextLink href={donationsPathOf(round)}>{tPledges("title")}</TextLink>
      )}
      <RoundProgress round={round} />
      <RoundActions key={status} round={round} onChanged={showChanged} />
    </>
  );
}
