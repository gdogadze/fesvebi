import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const STAGES = [
  "DRAFT",
  "IN_REVIEW",
  "READY",
  "FUNDRAISING",
  "DISBURSING",
  "CLOSED",
] as const satisfies RoundStatus[];
export type RoundStage = (typeof STAGES)[number];

/** How far the round has come: the horizontal line of `school-round`, on a phone a vertical one. */
export function RoundStages({ current }: { current: RoundStage }) {
  const t = useTranslations("rounds.stages");
  const currentIndex = STAGES.indexOf(current);
  // Nothing comes after closing, so that stage is done as soon as it is reached.
  const doneCount = current === "CLOSED" ? STAGES.length : currentIndex;
  return (
    <ol aria-label={t("label")} className="grid sm:grid-cols-6">
      {STAGES.map((stage, index) => {
        const isDone = index < doneCount;
        const isCurrent = index === currentIndex;
        return (
          <li
            key={stage}
            aria-current={isCurrent ? "step" : undefined}
            className={cn(
              "group relative pb-5 pl-10 leading-7 last:pb-0 sm:pt-9.5 sm:pb-0 sm:pl-0 sm:leading-normal",
              isCurrent && "font-bold",
              index > currentIndex && "text-muted-foreground",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-3.5 bottom-0 group-last:hidden sm:right-0 sm:bottom-auto sm:left-3.5 sm:border-l-0",
                isDone
                  ? "left-2.5 border-l-8 border-confirmed sm:top-2.5 sm:border-t-8"
                  : "left-3 border-l-4 border-dotted border-input sm:top-3 sm:border-t-4",
              )}
            />
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-0 left-0 size-7 rounded-full",
                isDone && "bg-confirmed",
                !isDone && "bg-background",
                !isDone && (isCurrent ? "border-7 border-primary" : "border-3 border-input"),
              )}
            />
            {t(stage)}
          </li>
        );
      })}
    </ol>
  );
}
