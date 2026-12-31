import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface DonationProgressProps {
  confirmedTetri: bigint;
  goalTetri: bigint;
  className?: string;
}

/**
 * The line of `round` and `school`: solid is confirmed, dots are still to come. It ends at the goal,
 * also when more was confirmed: the amount is in the text next to it. The first tetri already shows.
 */
export function DonationProgress({ confirmedTetri, goalTetri, className }: DonationProgressProps) {
  const t = useTranslations("publicRound");
  const reached = Math.min(100, Number((confirmedTetri * 100n) / goalTetri));
  const percent = confirmedTetri > 0n ? Math.max(1, reached) : reached;
  return (
    <div
      role="progressbar"
      aria-label={t("progress")}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("flex h-5 w-full items-center", className)}
    >
      <span style={{ flexGrow: percent }} className="h-3.5 basis-0 rounded-l-full bg-confirmed" />
      <span
        style={{ flexGrow: 100 - percent }}
        className="basis-0 border-t-4 border-dotted border-input"
      />
      <span className="size-5 shrink-0 rounded-full border-4 border-confirmed" />
    </div>
  );
}
