"use client";

import {
  getSchoolProgramsListQueryKey,
  type ProgramDetailDtoOutput,
  type SchoolRoundDto,
  useSchoolProgramsList,
  useSchoolRoundsList,
} from "@fesvebi/api-client";
import { formatGel } from "@fesvebi/shared/money";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { ProgramForm } from "@/features/rounds/components/program-form";
import { RoundEditor } from "@/features/rounds/components/round-editor";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { RoundsPending } from "@/features/rounds/components/rounds-pending";
import { useStoreRound } from "@/features/rounds/use-store-round";
import { PeopleTable } from "@/features/school/components/people-table";
import { useSchoolRole } from "@/features/school/school-role";
import { focusOnMount } from "@/lib/focus-on-mount";
import { useFormatDay } from "@/lib/format-day";

/** What is being edited: the program, a new round or the round with this ID. */
type Editing = "program" | "new-round" | { roundId: string };

/** The program of the active school and its rounds, or the form for one of them. */
export function SchoolRoundsPanel() {
  const t = useTranslations("rounds");
  const formatDay = useFormatDay();
  const queryClient = useQueryClient();
  const storeRound = useStoreRound();
  const isAdmin = useSchoolRole() === "SCHOOL_ADMIN";
  const programs = useSchoolProgramsList();
  const rounds = useSchoolRoundsList();
  const [editing, setEditing] = useState<Editing | null>(null);
  /** The form that was closed without saving. The focus returns to its button. */
  const [abandoned, setAbandoned] = useState<Editing | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);

  function open(next: Editing) {
    setOutcome(null);
    setAbandoned(null);
    setEditing(next);
  }

  function abandon() {
    setAbandoned(editing);
    setEditing(null);
  }

  function showSaved(text: string) {
    setEditing(null);
    setOutcome(text);
  }

  function showSavedProgram(saved: ProgramDetailDtoOutput) {
    queryClient.setQueryData(getSchoolProgramsListQueryKey(), [saved]);
    showSaved(t("program.saved"));
  }

  function showSavedRound(saved: SchoolRoundDto) {
    storeRound(saved);
    showSaved(t(saved.status === "DRAFT" ? "saved" : "transitions.IN_REVIEW.done"));
  }

  const title = <h1 className="text-[32px] leading-tight font-bold">{t("title")}</h1>;

  if (!programs.data || !rounds.data) {
    return (
      <>
        {title}
        <RoundsPending programs={programs} rounds={rounds} />
      </>
    );
  }

  const [program] = programs.data;
  if (!program) {
    return (
      <>
        {title}
        {isAdmin ? (
          <ProgramForm onSaved={showSavedProgram} />
        ) : (
          <p className="text-muted-foreground">{t("program.none")}</p>
        )}
      </>
    );
  }
  if (editing === "program") {
    return (
      <>
        {title}
        <ProgramForm program={program} onSaved={showSavedProgram} onCancel={abandon} />
      </>
    );
  }
  if (editing) {
    const round =
      editing === "new-round" ? undefined : rounds.data.find(({ id }) => id === editing.roundId);
    return (
      <RoundEditor
        round={round}
        rounds={rounds.data}
        onStored={storeRound}
        onSaved={showSavedRound}
        onClose={abandon}
      />
    );
  }

  function editButton({ id, number, status }: SchoolRoundDto) {
    if (!isAdmin || status !== "DRAFT") return null;
    const wasAbandoned = typeof abandoned === "object" && abandoned?.roundId === id;
    return (
      <Button
        ref={wasAbandoned ? focusOnMount : undefined}
        variant="link"
        size="sm"
        aria-label={t("editOf", { name: t("name", { number }) })}
        onClick={() => open({ roundId: id })}
        className="px-0 underline"
      >
        {t("edit")}
      </Button>
    );
  }

  function period({ fundraisingStartsAt, fundraisingEndsAt }: SchoolRoundDto) {
    if (!fundraisingStartsAt || !fundraisingEndsAt) return t("notSet");
    // The table is too narrow for two long days next to each other, but a day never breaks inside.
    const day = (moment: string) => formatDay(moment).replaceAll(" ", "\u00a0");
    return (
      <span className="whitespace-normal">
        {t("period", { start: day(fundraisingStartsAt), end: day(fundraisingEndsAt) })}
      </span>
    );
  }

  return (
    <>
      {title}
      {outcome && (
        <div ref={focusOnMount} tabIndex={-1} className="outline-none">
          <Note>{outcome}</Note>
        </div>
      )}
      <section
        aria-labelledby="program-title"
        className="flex max-w-160 flex-col items-start gap-3 wrap-anywhere"
      >
        <h2 id="program-title" className="text-[21px] leading-tight font-bold">
          {program.title}
        </h2>
        <p className="whitespace-pre-line">{program.description}</p>
        {isAdmin && (
          <Button
            ref={abandoned === "program" ? focusOnMount : undefined}
            variant="outline"
            size="sm"
            onClick={() => open("program")}
          >
            {t("program.edit")}
          </Button>
        )}
      </section>
      {rounds.data.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <PeopleTable
          label={t("title")}
          columns={[
            t("columns.round"),
            t("columns.status"),
            t("columns.goal"),
            t("columns.fundraising"),
            t("columns.action"),
          ]}
          amountColumn={2}
          tableFrom="xl"
          rows={rounds.data.map((round) => ({
            id: round.id,
            cells: [
              <TextLink key="round" href={`/school/rounds/${round.id}`}>
                <span className="whitespace-nowrap">{t("name", { number: round.number })}</span>
              </TextLink>,
              <RoundStatusBadge key="status" status={round.status} />,
              round.goalTetri ? formatGel(BigInt(round.goalTetri)) : t("notSet"),
              period(round),
              editButton(round),
            ],
          }))}
        />
      )}
      {isAdmin && (
        <div>
          <Button
            ref={abandoned === "new-round" ? focusOnMount : undefined}
            onClick={() => open("new-round")}
          >
            {t("add")}
          </Button>
        </div>
      )}
    </>
  );
}
