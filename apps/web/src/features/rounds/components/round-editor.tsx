"use client";

import { type SchoolRoundDto, useSchoolRecipientsList } from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { LoadFailure } from "@/components/load-failure";
import { Button } from "@/components/ui/button";
import { RoundForm } from "@/features/rounds/components/round-form";
import { RoundNextSteps } from "@/features/rounds/components/round-next-steps";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { focusOnMount } from "@/lib/focus-on-mount";

interface RoundEditorProps {
  /** The draft to change. Without it a new one is created. */
  round?: SchoolRoundDto;
  /** All rounds of the program. */
  rounds: SchoolRoundDto[];
  /** A saved draft whose form stays open, because it could not be sent for review. */
  onStored: (round: SchoolRoundDto) => void;
  onSaved: (round: SchoolRoundDto) => void;
  onClose: () => void;
}

/** The page of `school-round-terms`. It takes the place of the list, and the focus. */
export function RoundEditor({ round, rounds, onStored, onSaved, onClose }: RoundEditorProps) {
  const t = useTranslations("rounds");
  const tRecipients = useTranslations("recipients");
  const { data: recipients, error, refetch } = useSchoolRecipientsList();

  function form() {
    // The selects need their options before they can show what was chosen.
    if (recipients) {
      return (
        <RoundForm
          round={round}
          rounds={rounds}
          recipients={recipients}
          onStored={onStored}
          onSaved={onSaved}
        />
      );
    }
    if (!error) return <p role="status">{tRecipients("loading")}</p>;
    return (
      <LoadFailure
        error={error}
        fallback={tRecipients("loadFailed")}
        retry={() => void refetch()}
      />
    );
  }

  return (
    <>
      <div className="flex flex-col items-start gap-2">
        <Button variant="link" size="sm" className="px-0 underline" onClick={onClose}>
          {t("title")}
        </Button>
        <div className="flex flex-wrap items-center gap-4">
          <h1
            id="round-form-title"
            ref={focusOnMount}
            tabIndex={-1}
            className="text-[32px] leading-tight font-bold outline-none"
          >
            {round ? t("name", { number: round.number }) : t("add")}
          </h1>
          <RoundStatusBadge status="DRAFT" />
        </div>
      </div>
      <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,40rem)_320px]">
        {form()}
        <RoundNextSteps />
      </div>
    </>
  );
}
