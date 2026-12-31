"use client";

import {
  getMyPledgesListQueryKey,
  myPledgesList,
  type MyPledgePageDtoItemsItem,
} from "@fesvebi/api-client";
import { formatGel } from "@fesvebi/shared/money";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ActionButton } from "@/components/action-button";
import { useFocusOnNewItem, useItemPages } from "@/components/item-list";
import { LoadFailure } from "@/components/load-failure";
import { Button } from "@/components/ui/button";
import { PledgeStatusLine } from "@/features/pledge/components/pledge-status-line";
import { useFormatDay } from "@/lib/format-day";

/** The screen `my-donations`: the pledges of the signed-in donor, the newest first. */
export function MyDonations() {
  const t = useTranslations("myDonations");
  const { query, items } = useItemPages({
    queryKey: getMyPledgesListQueryKey(),
    loadPage: (cursor, signal) => myPledgesList({ cursor }, { signal }),
  });
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = query;
  const { listRef, showMoreRef, expectMore } = useFocusOnNewItem<HTMLUListElement>(items.length);
  const isEmpty = data !== undefined && items.length === 0;

  return (
    <div tabIndex={-1} className="flex flex-col gap-4 outline-none">
      {/* Always there, because a new live region does not announce what it already holds. */}
      <p role="status" className="empty:sr-only">
        {!data && !error && t("loading")}
        {isEmpty && t("empty")}
      </p>
      {isEmpty && (
        <Button asChild size="lg" className="w-full">
          <Link href="/schools">{t("chooseSchool")}</Link>
        </Button>
      )}
      {items.length > 0 && (
        <ul ref={listRef} aria-label={t("title")}>
          {items.map((donation) => (
            <Donation key={donation.referenceCode} donation={donation} />
          ))}
        </ul>
      )}
      {error && <LoadFailure error={error} fallback={t("failed")} retry={() => void refetch()} />}
      {hasNextPage && (
        <ActionButton
          ref={showMoreRef}
          variant="outline"
          size="lg"
          className="w-full"
          isBlocked={isFetchingNextPage}
          onClick={() => {
            expectMore();
            void fetchNextPage();
          }}
        >
          {isFetchingNextPage ? t("loading") : t("loadMore")}
        </ActionButton>
      )}
    </div>
  );
}

const LINK =
  "inline-flex min-h-11 items-center self-start rounded-md font-semibold text-primary underline underline-offset-4 outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50";

function Donation({ donation }: { donation: MyPledgePageDtoItemsItem }) {
  const t = useTranslations("myDonations");
  const tRounds = useTranslations("rounds");
  const formatDay = useFormatDay();
  const { referenceCode, status, createdAt, round, school, statusUrl } = donation;
  const amountTetri = donation.receivedTetri ?? donation.amountTetri;
  /** Several links have the same text, so a screen reader also hears whose they are. */
  const withCode = {
    code: referenceCode,
    hidden: (text: ReactNode) => <span className="sr-only">{text}</span>,
  };
  return (
    <li tabIndex={-1} className="flex flex-col gap-1.5 border-t py-4.5 wrap-anywhere outline-none">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <strong className="text-2xl tabular-nums">{formatGel(BigInt(amountTetri))}</strong>
        <span className="text-[15px] text-muted-foreground">
          {formatDay(createdAt, { hasYear: true })}
        </span>
      </div>
      <span>
        {t("source", { school: school.name, round: tRounds("name", { number: round.number }) })}
      </span>
      <PledgeStatusLine status={status} />
      {status === "PENDING" && (
        // Not `Link`: it would load the page, and send the token, before the donor asks.
        <a href={statusUrl} className={LINK}>
          {t.rich("instructions", withCode)}
        </a>
      )}
      {status === "CONFIRMED" && (
        <Link href={`/rounds/${round.id}`} className={LINK}>
          {t.rich("openRound", withCode)}
        </Link>
      )}
    </li>
  );
}
