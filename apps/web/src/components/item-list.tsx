"use client";

import { type QueryKey, useInfiniteQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { LoadFailure } from "@/components/load-failure";
import { Button } from "@/components/ui/button";
import { useApiErrorText } from "@/lib/api-error";
import { cn } from "@/lib/utils";

interface Page<Item> {
  items: Item[];
  nextCursor: string | null;
}

interface ItemListProps<Item> {
  queryKey: QueryKey;
  loadPage: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<Item>>;
  texts: { label: string; loading: string; failed: string; empty: string };
  /** The two lines of an item, and a third one when something in it waits for the user. */
  describe: (item: Item) => { title: string; details: string; waiting?: string };
  selectedId: string | null;
  onSelect: (item: Item) => void;
}

/** The left side of a list with a detail in a panel. It loads page by page. */
export function ItemList<Item extends { id: string }>({
  queryKey,
  loadPage,
  texts,
  describe,
  selectedId,
  onSelect,
}: ItemListProps<Item>) {
  const t = useTranslations("panel");
  const apiErrorText = useApiErrorText();
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery(
    {
      queryKey: [...queryKey, "pages"],
      queryFn: ({ pageParam, signal }) => loadPage(pageParam, signal),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: ({ nextCursor }) => nextCursor,
    },
  );

  const failure = error && (
    <LoadFailure message={apiErrorText(error, texts.failed)} retry={() => void refetch()} />
  );
  if (!data) return failure ?? <p role="status">{texts.loading}</p>;
  const items = data.pages.flatMap((page) => page.items);
  if (items.length === 0) return <p className="text-muted-foreground">{texts.empty}</p>;
  return (
    <div className="flex flex-col items-start gap-4">
      <ul aria-label={texts.label} className="flex w-full flex-col gap-1">
        {items.map((item) => {
          const { title, details, waiting } = describe(item);
          const isSelected = item.id === selectedId;
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-current={isSelected ? "true" : undefined}
                onClick={() => onSelect(item)}
                className={cn(
                  "w-full rounded-[14px] px-4.5 py-4 text-left wrap-anywhere outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                  isSelected && "bg-muted",
                )}
              >
                <strong className="block text-[17px]">{title}</strong>
                <span className="text-[15px] text-muted-foreground">{details}</span>
                {waiting && (
                  <span className="flex items-center gap-1.5 pt-1 text-[15px] font-semibold">
                    <Clock aria-hidden="true" className="size-4.5 shrink-0" />
                    {waiting}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {failure}
      {hasNextPage && (
        <Button
          variant="outline"
          size="sm"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? texts.loading : t("showMore")}
        </Button>
      )}
    </div>
  );
}
