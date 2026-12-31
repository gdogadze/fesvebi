"use client";

import {
  type DonationConfirmedDto,
  getSchoolPledgesListQueryKey,
  type SchoolPledgePageDto,
  type SchoolPledgePageDtoItemsItem,
  schoolPledgesList,
  type SchoolRoundDto,
  useSchoolProgramsList,
  useSchoolRoundsList,
} from "@fesvebi/api-client";
import { lastDayCodec } from "@fesvebi/shared/day";
import { formatGel } from "@fesvebi/shared/money";
import { CODE_PREFIX, transferDeadline } from "@fesvebi/shared/pledge";
import { isOperationAllowed } from "@fesvebi/shared/rounds/financial-operations";
import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { useFocusOnNewItem, useItemPages } from "@/components/item-list";
import { LoadFailure } from "@/components/load-failure";
import { Note } from "@/components/note";
import { type Outcome, OutcomeNote } from "@/components/outcome-note";
import { StatusFilter } from "@/components/status-filter";
import { TextField } from "@/components/text-field";
import { TextLink } from "@/components/text-link";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { RoundsPending } from "@/features/rounds/components/rounds-pending";
import { PeopleTable } from "@/features/school/components/people-table";
import { useSchoolRole } from "@/features/school/school-role";
import { PledgeConfirmation } from "@/features/school-pledges/components/pledge-confirmation";
import { useFormatDay } from "@/lib/format-day";

/** A cancelled pledge shows only in a search, because nothing waits for the accountant there. */
const LISTED = ["PENDING", "CONFIRMED", "EXPIRED"] as const;
type Listed = (typeof LISTED)[number];

const SEARCH_DELAY_MS = 300;

/** The page of `school-pledges`. Only the accountant may see the emails of the donors. */
export function SchoolPledgesPanel({ roundId }: { roundId: string }) {
  const t = useTranslations();
  const role = useSchoolRole();
  const programs = useSchoolProgramsList();
  const rounds = useSchoolRoundsList();
  const title = <h1 className="text-[32px] leading-tight font-bold">{t("schoolPledges.title")}</h1>;
  const allRounds = <TextLink href="/school/rounds">{t("rounds.title")}</TextLink>;

  if (role !== "SCHOOL_ACCOUNTANT") {
    return (
      <>
        {allRounds}
        {title}
        <Note variant="warning">{t("errors.FORBIDDEN")}</Note>
      </>
    );
  }
  if (!programs.data || !rounds.data) {
    return (
      <>
        {allRounds}
        {title}
        <RoundsPending programs={programs} rounds={rounds} />
      </>
    );
  }
  const [program] = programs.data;
  const round = rounds.data.find(({ id }) => id === roundId);
  if (!program || !round) {
    return (
      <>
        {allRounds}
        {title}
        <Note variant="warning">{t("rounds.notFound")}</Note>
      </>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-2 wrap-anywhere">
        <TextLink href={`/school/rounds/${round.id}`}>
          {t("rounds.fullName", { program: program.title, number: round.number })}
        </TextLink>
        <div className="flex flex-wrap items-center gap-4">
          {title}
          <RoundStatusBadge status={round.status} />
        </div>
      </div>
      <Pledges key={round.id} round={round} />
    </>
  );
}

function Pledges({ round }: { round: SchoolRoundDto }) {
  const t = useTranslations("schoolPledges");
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Listed>("PENDING");
  const { text, setText, code, clear } = useCodeSearch();
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  /** Takes the row out at once: the dialog that is open in it must not wait for the list. */
  function finish(pledge: SchoolPledgePageDtoItemsItem, { receivedTetri }: DonationConfirmedDto) {
    const queryKey = getSchoolPledgesListQueryKey(round.id);
    queryClient.setQueriesData<InfiniteData<SchoolPledgePageDto>>(
      { queryKey },
      (current) =>
        current && {
          ...current,
          pages: current.pages.map((page) => ({
            ...page,
            items: page.items.filter(({ id }) => id !== pledge.id),
          })),
        },
    );
    void queryClient.invalidateQueries({ queryKey });
    const amount = formatGel(BigInt(receivedTetri));
    setOutcome({ text: t("confirmed", { code: pledge.referenceCode, amount }) });
  }

  return (
    <>
      <OutcomeNote outcome={outcome} />
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="w-full sm:w-75">
          <TextField
            id="code"
            type="search"
            label={t("search")}
            autoComplete="off"
            spellCheck={false}
            className="h-12"
            value={text}
            onChange={({ target }) => setText(target.value)}
          />
        </div>
        <StatusFilter
          label={t("status")}
          options={LISTED.map((value) => ({ value, label: t(`statuses.${value}`) }))}
          selected={code ? null : status}
          onSelect={(next) => {
            clear();
            setStatus(next);
          }}
        />
      </div>
      <PledgeTable
        key={code || status}
        round={round}
        filter={code ? { code } : { status }}
        onConfirmed={finish}
      />
    </>
  );
}

/** The accountant types a code that every list has, so the field already begins it. */
function useCodeSearch() {
  const [text, setText] = useState(CODE_PREFIX);
  const [code, setCode] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setCode(codeOf(text)), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  function clear() {
    setText(CODE_PREFIX);
    setCode("");
  }
  return { text, setText, code, clear };
}

/** Empty when nothing but the beginning of every code is typed. */
function codeOf(text: string): string {
  const code = text.trim().toUpperCase();
  return CODE_PREFIX.startsWith(code) ? "" : code;
}

interface PledgeTableProps {
  round: SchoolRoundDto;
  filter: { status: Listed; code?: undefined } | { code: string; status?: undefined };
  onConfirmed: (pledge: SchoolPledgePageDtoItemsItem, confirmed: DonationConfirmedDto) => void;
}

function PledgeTable({ round, filter, onConfirmed }: PledgeTableProps) {
  const t = useTranslations("schoolPledges");
  const tPanel = useTranslations("panel");
  const formatDay = useFormatDay();
  const { query, items } = useItemPages({
    queryKey: getSchoolPledgesListQueryKey(round.id, filter),
    loadPage: (cursor, signal) => schoolPledgesList(round.id, { ...filter, cursor }, { signal }),
  });
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = query;
  const { listRef, showMoreRef, expectMore } = useFocusOnNewItem<HTMLTableSectionElement>(
    items.length,
  );
  const list = filter.status ?? "found";

  function deadlineOf({ expiresAt }: SchoolPledgePageDtoItemsItem): Date {
    const expiry = new Date(expiresAt);
    return round.fundraisingEndsAt
      ? transferDeadline(expiry, lastDayCodec.decode(round.fundraisingEndsAt))
      : expiry;
  }

  return (
    <div tabIndex={-1} className="flex flex-col items-start gap-4 outline-none">
      {/* Always there, because a new live region does not announce what it already holds. */}
      <p role="status" className="text-muted-foreground empty:sr-only">
        {!data && !error && t("loading")}
        {data && items.length === 0 && t(`empty.${list}`)}
      </p>
      {items.length > 0 && (
        <PeopleTable
          label={t(`lists.${list}`)}
          tableFrom="xl"
          amountColumn={1}
          bodyRef={listRef}
          columns={[
            t("columns.code"),
            t("columns.amount"),
            t("columns.email"),
            t("columns.created"),
            t("columns.expires"),
            t("columns.confirmation"),
          ]}
          rows={items.map((pledge) => ({
            id: pledge.id,
            cells: [
              pledge.referenceCode,
              formatGel(BigInt(pledge.amountTetri)),
              pledge.donorEmail,
              formatDay(pledge.createdAt),
              formatDay(deadlineOf(pledge)),
              <Confirmation
                key="confirmation"
                pledge={pledge}
                hasStatus={list === "found"}
                canConfirm={isOperationAllowed("confirmDonation", round.status)}
                onConfirmed={(confirmed) => onConfirmed(pledge, confirmed)}
              />,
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

interface ConfirmationProps {
  pledge: SchoolPledgePageDtoItemsItem;
  /** The list has pledges of different statuses. */
  hasStatus: boolean;
  canConfirm: boolean;
  onConfirmed: (confirmed: DonationConfirmedDto) => void;
}

/** What was received, or the button to write it down. */
function Confirmation({ pledge, hasStatus, canConfirm, onConfirmed }: ConfirmationProps) {
  const t = useTranslations("schoolPledges");
  const formatDay = useFormatDay();
  const { status, confirmation } = pledge;
  const isOpen = status === "PENDING" || status === "EXPIRED";
  return (
    <span className="flex flex-col items-start xl:items-end">
      {hasStatus && <span>{t(`statuses.${status}`)}</span>}
      {confirmation && (
        <>
          <strong className="tabular-nums">
            {t("received", { amount: formatGel(BigInt(confirmation.receivedTetri)) })}
          </strong>
          <span className="max-w-60 text-[15px] wrap-anywhere whitespace-normal text-muted-foreground">
            {t("transfer", {
              day: formatDay(confirmation.bankDate),
              ref: confirmation.bankTransactionRef,
            })}
          </span>
        </>
      )}
      {isOpen && canConfirm && <PledgeConfirmation pledge={pledge} onConfirmed={onConfirmed} />}
    </span>
  );
}
