"use client";

import {
  type SchoolRoundDto,
  useSchoolProgramsList,
  useSchoolRoundsList,
} from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { type Outcome, OutcomeNote } from "@/components/outcome-note";
import { TextLink } from "@/components/text-link";
import { RoundActions } from "@/features/rounds/components/round-actions";
import { type RoundStage, RoundStages } from "@/features/rounds/components/round-stages";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { RoundsPending } from "@/features/rounds/components/rounds-pending";
import { useStoreRound } from "@/features/rounds/use-store-round";

/** The page of `school-round`: how far a round has come, and what can be done with it now. */
export function SchoolRoundPanel({ id }: { id: string }) {
  const t = useTranslations("rounds");
  const programs = useSchoolProgramsList();
  const rounds = useSchoolRoundsList();
  const storeRound = useStoreRound();
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  function showChanged(changed: SchoolRoundDto) {
    storeRound(changed);
    setOutcome({ text: t("moved", { status: t(`statuses.${changed.status}`) }) });
  }

  const back = <TextLink href="/school/rounds">{t("title")}</TextLink>;

  if (!programs.data || !rounds.data) {
    return (
      <>
        {back}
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
        <h1 className="text-[32px] leading-tight font-bold">{t("roundTitle")}</h1>
        <Note variant="warning">{t("notFound")}</Note>
      </>
    );
  }

  const { status, number, reviewNote } = round;
  const stage = stageOf(round);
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
      {stage && <RoundStages current={stage} />}
      <StopReason round={round} />
      {status === "DRAFT" && reviewNote && (
        <Note variant="warning">
          <p className="font-semibold">{t("reviewNote")}</p>
          <p className="whitespace-pre-line">{reviewNote}</p>
        </Note>
      )}
      <RoundActions key={status} round={round} onChanged={showChanged} />
    </>
  );
}

function StopReason({ round: { status, statusReason } }: { round: SchoolRoundDto }) {
  const t = useTranslations("rounds");
  if (status !== "SUSPENDED" && status !== "CANCELLED") return null;
  return (
    <Note variant="warning">
      <p>{t(`stopped.${status}`)}</p>
      <p className="whitespace-pre-line">{t("stopped.reason", { reason: statusReason ?? "" })}</p>
    </Note>
  );
}

/** A suspended round waits at the stage to which it returns. A cancelled one goes nowhere. */
function stageOf({ status, statusBeforeSuspend }: SchoolRoundDto): RoundStage | null {
  const stage = status === "SUSPENDED" ? statusBeforeSuspend : status;
  return stage === "SUSPENDED" || stage === "CANCELLED" ? null : stage;
}
