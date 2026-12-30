"use client";

import {
  getOperatorRoundsListQueryKey,
  type OperatorRoundPageDtoItemsItem,
  operatorRoundsList,
} from "@fesvebi/api-client";
import { type RoundStatus, roundStatusSchema } from "@fesvebi/shared/rounds/status";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ItemList, type ItemPages, useItemPages } from "@/components/item-list";
import { StatusFilter } from "@/components/status-filter";
import { OperatorRoundPage } from "@/features/rounds/components/operator-round-page";
import { focusOnMount } from "@/lib/focus-on-mount";

type OperatorRound = OperatorRoundPageDtoItemsItem;

function roundPages(status: RoundStatus): ItemPages<OperatorRound> {
  return {
    queryKey: getOperatorRoundsListQueryKey({ status }),
    loadPage: (cursor, signal) => operatorRoundsList({ status, cursor }, { signal }),
  };
}

/** The rounds of all schools by status. The page of the chosen one takes the place of the list. */
export function OperatorRoundPanel() {
  const t = useTranslations("operatorRounds");
  const tRounds = useTranslations("rounds");
  const [status, setStatus] = useState<RoundStatus>("IN_REVIEW");
  const [opened, setOpened] = useState<OperatorRound | null>(null);
  /** The round whose page was closed. The focus returns to it, or to the title if it has moved. */
  const [closed, setClosed] = useState<{ id: string; hasMoved: boolean } | null>(null);

  if (opened) {
    return (
      <OpenedRound
        opened={opened}
        pages={roundPages(status)}
        onClose={(hasMoved) => {
          setClosed({ id: opened.id, hasMoved });
          setOpened(null);
        }}
      />
    );
  }
  return (
    <>
      <h1
        ref={closed?.hasMoved ? focusOnMount : undefined}
        tabIndex={-1}
        className="text-[32px] leading-tight font-bold outline-none"
      >
        {tRounds("title")}
      </h1>
      <StatusFilter
        label={t("status")}
        options={roundStatusSchema.options.map((value) => ({
          value,
          label: tRounds(`statuses.${value}`),
        }))}
        selected={status}
        onSelect={(next) => {
          setClosed(null);
          setStatus(next);
        }}
      />
      <ItemList
        {...roundPages(status)}
        texts={{
          label: tRounds("title"),
          loading: tRounds("loading"),
          failed: tRounds("loadFailed"),
          empty: t("empty"),
          choose: t("choose"),
        }}
        describe={({ school, program, number }) => ({
          title: school.name,
          details: tRounds("fullName", { program: program.title, number }),
        })}
        selectedId={null}
        focusedId={closed && !closed.hasMoved ? closed.id : undefined}
        onSelect={setOpened}
      />
    </>
  );
}

interface OpenedRoundProps {
  /** The round as it was in the list. */
  opened: OperatorRound;
  pages: ItemPages<OperatorRound>;
  onClose: (hasMoved: boolean) => void;
}

/** Follows the list, because the school can change its bank details while the operator reads. */
function OpenedRound({ opened, pages, onClose }: OpenedRoundProps) {
  const { items } = useItemPages(pages);
  const [moved, setMoved] = useState<OperatorRound | null>(null);
  const round = moved ?? items.find(({ id }) => id === opened.id) ?? opened;
  return (
    <OperatorRoundPage round={round} onMoved={setMoved} onClose={() => onClose(moved !== null)} />
  );
}
