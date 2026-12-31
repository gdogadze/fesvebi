"use client";

import {
  getLedgerListQueryKey,
  type LedgerCorrectedDto,
  type LedgerEntryPageDtoItemsItem,
  ledgerList,
  type OperatorRoundPageDtoItemsItem,
} from "@fesvebi/api-client";
import { correctionRefusal, LEDGER_ENTRY_REVERSED } from "@fesvebi/shared/ledger";
import { formatGel } from "@fesvebi/shared/money";
import { isOperationAllowed } from "@fesvebi/shared/rounds/financial-operations";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { useFocusOnNewItem, useItemPages } from "@/components/item-list";
import { LoadFailure } from "@/components/load-failure";
import { type Outcome, OutcomeNote } from "@/components/outcome-note";
import { Button } from "@/components/ui/button";
import { LedgerCorrection } from "@/features/operator-ledger/components/ledger-correction";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { PeopleTable } from "@/features/school/components/people-table";
import { apiErrorCode } from "@/lib/api-error";
import { focusOnMount } from "@/lib/focus-on-mount";
import { useFormatDay } from "@/lib/format-day";

type Entry = LedgerEntryPageDtoItemsItem;

interface RoundLedgerProps {
  round: OperatorRoundPageDtoItemsItem;
  onClose: () => void;
}

/** Every entry in the ledger of a round, in the table of `school-pledges`. */
export function RoundLedger({ round, onClose }: RoundLedgerProps) {
  const t = useTranslations("operatorLedger");
  const tErrors = useTranslations("errors");
  const tRounds = useTranslations("rounds");
  const queryClient = useQueryClient();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** The row of the entry stays, so a new key takes its open dialog away. */
  const [corrections, setCorrections] = useState(0);

  function finish(result: Outcome) {
    setCorrections((count) => count + 1);
    setOutcome(result);
    refresh();
  }

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: getLedgerListQueryKey(round.id) });
  }

  function handleFailure(error: unknown) {
    // Nothing is left to correct, so the dialog cannot stay.
    if (apiErrorCode(error) === LEDGER_ENTRY_REVERSED) {
      finish({ text: tErrors("LEDGER_ENTRY_REVERSED"), hasFailed: true });
    } else {
      refresh();
    }
  }

  return (
    <>
      <div className="flex flex-col items-start gap-2 wrap-anywhere">
        <Button
          variant="link"
          size="sm"
          className="h-auto min-h-11 px-0 text-left whitespace-normal underline"
          onClick={onClose}
        >
          {tRounds("fullName", { program: round.program.title, number: round.number })}
        </Button>
        <div className="flex flex-wrap items-center gap-4">
          <h1
            ref={focusOnMount}
            tabIndex={-1}
            className="text-[32px] leading-tight font-bold outline-none"
          >
            {t("title")}
          </h1>
          <RoundStatusBadge status={round.status} />
        </div>
      </div>
      <OutcomeNote outcome={outcome} />
      <EntryTable
        round={round}
        corrections={corrections}
        onCorrected={({ amountTetri }) =>
          finish({ text: t("corrected", { amount: formatGel(BigInt(amountTetri)) }) })
        }
        onFailed={handleFailure}
      />
    </>
  );
}

interface EntryTableProps {
  round: OperatorRoundPageDtoItemsItem;
  corrections: number;
  onCorrected: (corrected: LedgerCorrectedDto) => void;
  onFailed: (error: unknown) => void;
}

function EntryTable({ round, corrections, onCorrected, onFailed }: EntryTableProps) {
  const t = useTranslations("operatorLedger");
  const tPanel = useTranslations("panel");
  const formatDay = useFormatDay();
  const { query, items } = useItemPages({
    queryKey: getLedgerListQueryKey(round.id),
    loadPage: (cursor, signal) => ledgerList(round.id, { cursor }, { signal }),
  });
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = query;
  const { listRef, showMoreRef, expectMore } = useFocusOnNewItem<HTMLTableSectionElement>(
    items.length,
  );
  const isOpen = isOperationAllowed("feeOrCorrection", round.status);

  function canCorrect({ type, correctedTetri }: Entry): boolean {
    return isOpen && !correctionRefusal({ type, correctedTetri: BigInt(correctedTetri) });
  }

  return (
    <div tabIndex={-1} className="flex flex-col items-start gap-4 outline-none">
      {/* Always there, because a new live region does not announce what it already holds. */}
      <p role="status" className="text-muted-foreground empty:sr-only">
        {!data && !error && t("loading")}
        {data && items.length === 0 && t("empty")}
      </p>
      {items.length > 0 && (
        <PeopleTable
          label={t("title")}
          tableFrom="xl"
          amountColumn={1}
          bodyRef={listRef}
          columns={[
            t("columns.type"),
            t("columns.amount"),
            t("columns.origin"),
            t("columns.occurred"),
            t("columns.recorded"),
            t("columns.correction"),
          ]}
          rows={items.map((entry) => ({
            id: entry.id,
            cells: [
              <span key="type" className="flex flex-col">
                <span>{t(`types.${entry.type}`)}</span>
                {entry.referenceCode && (
                  <span className="font-normal whitespace-nowrap text-muted-foreground">
                    {entry.referenceCode}
                  </span>
                )}
              </span>,
              formatGel(BigInt(entry.amountTetri)),
              t(`origins.${entry.origin}`),
              formatDay(entry.occurredAt),
              formatDay(entry.recordedAt),
              <span key="correction" className="flex flex-col items-start xl:items-end">
                <EntryDetails
                  entry={entry}
                  original={items.find(({ id }) => id === entry.relatedEntryId)}
                />
                {canCorrect(entry) && (
                  <LedgerCorrection
                    key={corrections}
                    entry={entry}
                    onCorrected={onCorrected}
                    onFailed={onFailed}
                  />
                )}
              </span>,
            ],
          }))}
        />
      )}
      {error && (
        <LoadFailure error={error} fallback={t("loadFailed")} retry={() => void refetch()} />
      )}
      {hasNextPage && (
        <ActionButton
          ref={showMoreRef}
          variant="outline"
          size="sm"
          isBlocked={isFetchingNextPage}
          onClick={() => {
            expectMore();
            void fetchNextPage();
          }}
        >
          {isFetchingNextPage ? t("loading") : tPanel("showMore")}
        </ActionButton>
      )}
    </div>
  );
}

/**
 * What an entry is worth after its corrections, or what a correction corrects and why. The original
 * is older than its corrections, so it may be on a page that is not loaded yet.
 */
function EntryDetails({ entry, original }: { entry: Entry; original?: Entry }) {
  const t = useTranslations("operatorLedger");
  const formatDay = useFormatDay();
  const { type, amountTetri, correctedTetri, note } = entry;
  return (
    <>
      {correctedTetri !== amountTetri && (
        <strong className="max-w-60 whitespace-normal tabular-nums">
          {t("afterCorrection", { amount: formatGel(BigInt(correctedTetri)) })}
        </strong>
      )}
      {type === "CORRECTION" && original && (
        <span className="max-w-60 whitespace-normal">
          {t("corrects", {
            type: t(`types.${original.type}`),
            day: formatDay(original.occurredAt),
          })}
        </span>
      )}
      {note && (
        <span className="max-w-60 text-[15px] wrap-anywhere whitespace-pre-line text-muted-foreground">
          {note}
        </span>
      )}
    </>
  );
}
