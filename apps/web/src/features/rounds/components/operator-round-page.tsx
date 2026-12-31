import {
  getOperatorRoundsListQueryKey,
  type OperatorRoundPageDtoItemsItem,
  type SchoolRoundDto,
} from "@fesvebi/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type Outcome, OutcomeNote } from "@/components/outcome-note";
import { Button } from "@/components/ui/button";
import { OperatorRoundTerms } from "@/features/rounds/components/operator-round-terms";
import { RoundDecision } from "@/features/rounds/components/round-decision";
import { RoundProgress } from "@/features/rounds/components/round-progress";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { focusOnMount } from "@/lib/focus-on-mount";

interface OperatorRoundPageProps {
  round: OperatorRoundPageDtoItemsItem;
  /** The round has a new status. */
  onMoved: (round: OperatorRoundPageDtoItemsItem) => void;
  onOpenLedger: () => void;
  onClose: () => void;
}

/** The page of `operator-round`: the terms of a round and the decision about it. */
export function OperatorRoundPage({
  round,
  onMoved,
  onOpenLedger,
  onClose,
}: OperatorRoundPageProps) {
  const t = useTranslations("rounds");
  const tLedger = useTranslations("operatorLedger");
  const queryClient = useQueryClient();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const { status, number, program } = round;

  function showChanged(changed: SchoolRoundDto) {
    // The answer has no school and no names of the recipients.
    onMoved({ ...round, ...changed });
    setOutcome({ text: t("moved", { status: t(`statuses.${changed.status}`) }) });
    void queryClient.invalidateQueries({ queryKey: getOperatorRoundsListQueryKey() });
  }

  return (
    <>
      <div className="flex flex-col items-start gap-2">
        <Button variant="link" size="sm" className="px-0 underline" onClick={onClose}>
          {t("title")}
        </Button>
        <div className="flex flex-wrap items-center gap-4">
          <h1
            ref={focusOnMount}
            tabIndex={-1}
            className="text-[32px] leading-tight font-bold wrap-anywhere outline-none"
          >
            {t("fullName", { program: program.title, number })}
          </h1>
          <RoundStatusBadge status={status} />
        </div>
      </div>
      <OutcomeNote outcome={outcome} />
      <Button variant="link" size="sm" className="self-start px-0 underline" onClick={onOpenLedger}>
        {tLedger("title")}
      </Button>
      <RoundProgress round={round} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-10 xl:grid-cols-[minmax(0,1fr)_340px]">
        <OperatorRoundTerms round={round} />
        <RoundDecision key={status} round={round} onChanged={showChanged} />
      </div>
    </>
  );
}
