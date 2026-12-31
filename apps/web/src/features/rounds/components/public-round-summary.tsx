import { formatGel } from "@fesvebi/shared/money";
import type { PublicRound } from "@fesvebi/shared/rounds/public-round";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { DonationProgress } from "@/features/rounds/components/donation-progress";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { useFormatDay } from "@/lib/format-day";

/** The status, the progress and the way to donate. On a desktop it is the card next to the terms. */
export function PublicRoundSummary({ round }: { round: PublicRound }) {
  const t = useTranslations("publicRound");
  const tTerms = useTranslations("rounds.terms");
  const formatDay = useFormatDay();
  const { id, status, goalTetri, confirmedTetri, fundraisingStartsAt, school, pledgeAllowed } =
    round;
  const goal = goalTetri !== null && formatGel(goalTetri);
  // Before the start there is nothing to compare with the goal.
  const isStarted = status !== "READY";
  const amount = isStarted ? formatGel(confirmedTetri) : goal;
  return (
    <div className="flex flex-col items-start gap-4 xl:col-start-2 xl:rounded-2xl xl:border xl:bg-card xl:p-7">
      <RoundStatusBadge status={status} />
      {goal && amount && (
        <p className="@container w-full">
          {/* A long amount gets smaller instead of breaking: a character is at most 0.53em wide. */}
          <strong
            style={{ "--length": amount.length } as CSSProperties}
            className="block text-[length:min(42px,calc(100cqi/(var(--length)*0.53)))] leading-[1.15] whitespace-nowrap tabular-nums xl:text-[length:min(48px,calc(100cqi/(var(--length)*0.53)))]"
          >
            {amount}
          </strong>
          {isStarted ? t("confirmedOf", { goal }) : tTerms("goalTetri")}
        </p>
      )}
      {goalTetri !== null && isStarted && (
        <DonationProgress confirmedTetri={confirmedTetri} goalTetri={goalTetri} />
      )}
      {status === "READY" && !school.suspended && fundraisingStartsAt && (
        <p>{t("starts", { day: formatDay(fundraisingStartsAt, { form: "on", hasYear: true }) })}</p>
      )}
      {pledgeAllowed && (
        <Button asChild size="lg" className="w-full xl:mt-2">
          <Link href={`/donate/${id}`}>{t("donate")}</Link>
        </Button>
      )}
    </div>
  );
}
