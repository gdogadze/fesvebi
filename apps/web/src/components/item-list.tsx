"use client";

import { type QueryKey, useInfiniteQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { LoadFailure } from "@/components/load-failure";
import { focusOnMount } from "@/lib/focus-on-mount";
import { cn } from "@/lib/utils";

interface Page<Item> {
  items: Item[];
  nextCursor: string | null;
}

/** Where the items come from. */
export interface ItemPages<Item> {
  queryKey: QueryKey;
  loadPage: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<Item>>;
}

interface ItemListProps<Item> extends ItemPages<Item> {
  /** `choose` stands in for the detail while nothing is selected. */
  texts: { label: string; loading: string; failed: string; empty: string; choose: string };
  /** The two lines of an item, and a third one when something in it waits for the user. */
  describe: (item: Item) => { title: string; details: string; waiting?: string };
  selectedId: string | null;
  /** An item whose page took the place of the list. It gets the focus back. */
  focusedId?: string;
  onSelect: (item: Item) => void;
  /** The detail of the selected item. Without it the item opens in place of the list. */
  children?: ReactNode;
}

/** The items that are loaded so far. Everyone who asks for the same pages shares them. */
export function useItemPages<Item>({ queryKey, loadPage }: ItemPages<Item>) {
  const query = useInfiniteQuery({
    queryKey: [...queryKey, "pages"],
    queryFn: ({ pageParam, signal }) => loadPage(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ nextCursor }) => nextCursor,
  });
  return { query, items: query.data?.pages.flatMap((page) => page.items) ?? [] };
}

/** A list in a panel that loads page by page, and next to it the detail of the chosen item. */
export function ItemList<Item extends { id: string }>({
  queryKey,
  loadPage,
  texts,
  describe,
  selectedId,
  focusedId,
  onSelect,
  children,
}: ItemListProps<Item>) {
  const t = useTranslations("panel");
  const { query, items } = useItemPages({ queryKey, loadPage });
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = query;
  const { listRef, showMoreRef, expectMore } = useFocusOnNewItem<HTMLUListElement>(items.length);
  const { detailRef, showDetail } = useDetailFocus();

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div tabIndex={-1} className="flex flex-col items-start gap-4 outline-none">
        {/* Always there, because a new live region does not announce what it already holds. */}
        <p role="status" className="text-muted-foreground empty:sr-only">
          {!data && !error && texts.loading}
          {data && items.length === 0 && texts.empty}
        </p>
        {items.length > 0 && (
          <ul ref={listRef} aria-label={texts.label} className="flex w-full flex-col gap-1">
            {items.map((item) => {
              const { title, details, waiting } = describe(item);
              const isSelected = item.id === selectedId;
              return (
                <li key={item.id}>
                  <button
                    ref={item.id === focusedId ? focusOnMount : undefined}
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => {
                      onSelect(item);
                      showDetail();
                    }}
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
        )}
        {error && (
          <LoadFailure error={error} fallback={texts.failed} retry={() => void refetch()} />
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
            {isFetchingNextPage ? texts.loading : t("showMore")}
          </ActionButton>
        )}
      </div>
      <div ref={detailRef} tabIndex={-1} className="min-w-0 scroll-mt-4 outline-none">
        {children}
        {selectedId === null && items.length > 0 && (
          <p className="text-muted-foreground max-lg:hidden">{texts.choose}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Moves the focus from "show more", which may be gone, to the first item that it added: to its
 * button, or to the item itself when it has none. The list can also be the body of a table.
 */
export function useFocusOnNewItem<List extends HTMLElement>(count: number) {
  const listRef = useRef<List>(null);
  const showMoreRef = useRef<HTMLButtonElement>(null);
  const firstNewRef = useRef<number | null>(null);

  useEffect(() => {
    const firstNew = firstNewRef.current;
    if (firstNew === null || count <= firstNew) return;
    firstNewRef.current = null;
    // Not when the user has gone on to something else meanwhile.
    if ([document.body, showMoreRef.current].includes(document.activeElement as HTMLElement)) {
      const item = listRef.current?.querySelectorAll<HTMLElement>("li, tr")[firstNew];
      (item?.querySelector("button") ?? item)?.focus();
    }
  }, [count]);

  return { listRef, showMoreRef, expectMore: () => (firstNewRef.current = count) };
}

/**
 * Moves the focus to the detail at once, also while it loads and when the same item is chosen
 * again, and to its title when it has loaded. On a phone the detail is below the list, where nobody
 * would see that it has changed.
 */
function useDetailFocus() {
  const detailRef = useRef<HTMLDivElement>(null);
  const [choices, setChoices] = useState(0);

  useEffect(() => {
    const detail = detailRef.current;
    if (choices === 0 || !detail) return;
    const title = detail.querySelector("h2");
    (title ?? detail).focus({ preventScroll: true });
    bringIntoView(detail);
    if (title) return;

    // The page can be too short to scroll far enough before the detail has loaded.
    let scrolledTo = window.scrollY;
    const observer = new MutationObserver(() => {
      const hasUserScrolled = Math.abs(window.scrollY - scrolledTo) > 1;
      if (!hasUserScrolled) {
        bringIntoView(detail);
        scrolledTo = window.scrollY;
      }
      const loadedTitle = detail.querySelector("h2");
      if (!loadedTitle) return;
      observer.disconnect();
      const isFocusHere = [detail, document.body].includes(document.activeElement as HTMLElement);
      if (isFocusHere) loadedTitle.focus({ preventScroll: true });
    });
    observer.observe(detail, { childList: true });
    return () => observer.disconnect();
  }, [choices]);

  return { detailRef, showDetail: () => setChoices((count) => count + 1) };
}

/** Moves the page only when the element starts above the window or in its lower half. */
function bringIntoView(element: HTMLElement) {
  const { top } = element.getBoundingClientRect();
  if (top < 0 || top > window.innerHeight / 2) element.scrollIntoView();
}
