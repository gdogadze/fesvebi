import type { PublicRound } from "@fesvebi/shared/rounds/public-round";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { type Term, TermList } from "@/features/rounds/components/term-list";
import { useFormatDay } from "@/lib/format-day";
import { cn } from "@/lib/utils";

/** How many of the four dates are behind a round. A stopped round is not on its way. */
const DONE_COUNTS: Partial<Record<RoundStatus, number>> = {
  READY: 0,
  FUNDRAISING: 1,
  DISBURSING: 2,
  CLOSED: 4,
};

/** The dates of a round: a line of steps, or plain rows when the round was stopped. */
export function PublicRoundDates({ round }: { round: PublicRound }) {
  const t = useTranslations("publicRound");
  const tTerms = useTranslations("rounds.terms");
  const formatDay = useFormatDay();
  const { fundraisingStartsAt, fundraisingEndsAt, disbursementDeadline, carryoverDeadline } = round;
  // The reason stays when a cancelled round is closed: its steps were not taken either.
  const doneCount = round.statusReason === null ? DONE_COUNTS[round.status] : undefined;

  const day = (date: Date | null, form?: "by") => date && formatDay(date, { form, hasYear: true });

  const rows: Term[] =
    doneCount === undefined
      ? [
          [tTerms("fundraisingStartsAt"), day(fundraisingStartsAt)],
          [tTerms("fundraisingEndsAt"), day(fundraisingEndsAt)],
          [tTerms("disbursementDeadline"), day(disbursementDeadline)],
          [tTerms("carryoverDeadline"), day(carryoverDeadline)],
        ]
      : [
          [
            doneCount > 0 ? t("steps.started") : tTerms("fundraisingStartsAt"),
            day(fundraisingStartsAt),
          ],
          // The school can end it earlier, and then this day is only the latest possible one.
          doneCount > 1
            ? [t("steps.ended"), day(fundraisingEndsAt, "by")]
            : [tTerms("fundraisingEndsAt"), day(fundraisingEndsAt)],
          [
            t(doneCount > 2 ? "steps.disbursed" : "steps.disbursement"),
            day(disbursementDeadline, "by"),
          ],
          [
            t(doneCount > 3 ? "steps.carriedOver" : "steps.carryover"),
            day(carryoverDeadline, "by"),
          ],
        ];
  const filled = rows.filter(([, value]) => value !== null);
  if (filled.length === 0) return null;

  return (
    <section aria-labelledby="round-dates" className="flex flex-col gap-5 xl:gap-6">
      <h2 id="round-dates" className="text-[26px] leading-tight font-bold xl:text-[28px]">
        {tTerms("sections.dates")}
      </h2>
      {doneCount === undefined ? (
        <TermList terms={filled} />
      ) : (
        <ol className="xl:grid xl:grid-cols-4">
          {filled.map(([name, value], index) => (
            <Step key={name} isDone={index < doneCount} isCurrent={index === doneCount}>
              <h3 className="mb-1 text-lg leading-[1.4] font-bold xl:mb-0 xl:text-[17px]">
                {name}
              </h3>
              <p className="text-base text-muted-foreground">{value}</p>
            </Step>
          ))}
        </ol>
      )}
    </section>
  );
}

interface StepProps {
  isDone: boolean;
  isCurrent: boolean;
  children: ReactNode;
}

/** A step with its part of the line: Leaf when it is done, dots while it is still to come. */
function Step({ isDone, isCurrent, children }: StepProps) {
  return (
    <li
      aria-current={isCurrent ? "step" : undefined}
      className="group relative pb-5.5 pl-15 last:pb-0 xl:pt-12 xl:pr-3 xl:pb-0 xl:pl-0"
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-0 bottom-0 group-last:hidden xl:right-0 xl:bottom-auto xl:left-0 xl:border-l-0",
          isDone
            ? "left-[17px] border-l-10 border-confirmed xl:top-[13px] xl:border-t-10"
            : "left-5 border-l-4 border-dotted border-input xl:top-4 xl:border-t-4",
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "absolute -top-0.5 left-1 size-9 rounded-full xl:top-0 xl:left-0",
          isDone ? "bg-confirmed" : "border-4 bg-background",
          !isDone && (isCurrent ? "border-primary" : "border-input"),
        )}
      />
      {children}
    </li>
  );
}
