"use client";

import { getOperatorApplicationsListQueryKey, operatorApplicationsList } from "@fesvebi/api-client";
import type { ApplicationStatus } from "@fesvebi/shared/school-application";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { LoadFailure } from "@/components/load-failure";
import { Button } from "@/components/ui/button";
import { useApiErrorText } from "@/lib/api-error";
import { useFormatDay } from "@/lib/format-day";
import { cn } from "@/lib/utils";

interface ApplicationListProps {
  status: ApplicationStatus;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function ApplicationList({ status, selectedId, onSelect }: ApplicationListProps) {
  const t = useTranslations("applicationReview");
  const formatDay = useFormatDay();
  const apiErrorText = useApiErrorText();
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery(
    {
      queryKey: [...getOperatorApplicationsListQueryKey({ status }), "pages"],
      queryFn: ({ pageParam, signal }) =>
        operatorApplicationsList({ status, cursor: pageParam }, { signal }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: ({ nextCursor }) => nextCursor,
    },
  );

  const failure = error && (
    <LoadFailure message={apiErrorText(error, t("listFailed"))} retry={() => void refetch()} />
  );
  if (!data) return failure ?? <p role="status">{t("listLoading")}</p>;
  const applications = data.pages.flatMap(({ items }) => items);
  if (applications.length === 0) {
    return <p className="text-muted-foreground">{t("empty")}</p>;
  }
  return (
    <div className="flex flex-col items-start gap-4">
      <ul aria-label={t("list")} className="flex w-full flex-col gap-1">
        {applications.map(({ id, schoolName, municipality, createdAt }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={id === selectedId ? "true" : undefined}
              onClick={() => onSelect(id)}
              className={cn(
                "w-full rounded-[14px] px-4.5 py-4 text-left wrap-anywhere outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                id === selectedId && "bg-muted",
              )}
            >
              <strong className="block text-[17px]">{schoolName}</strong>
              <span className="text-[15px] text-muted-foreground">
                {t("sentFrom", { municipality: municipality.nameKa, day: formatDay(createdAt) })}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {failure}
      {hasNextPage && (
        <Button
          variant="outline"
          size="sm"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {t(isFetchingNextPage ? "listLoading" : "showMore")}
        </Button>
      )}
    </div>
  );
}
