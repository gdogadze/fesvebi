import { formatGel } from "@fesvebi/shared/money";
import type { PublicRound } from "@fesvebi/shared/rounds/public-round";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { useFormatDay } from "@/lib/format-day";

/** The status, the goal and the way to donate. On a desktop it is the card next to the terms. */
export function PublicRoundSummary({ round }: { round: PublicRound }) {
  const t = useTranslations("publicRound");
  const tTerms = useTranslations("rounds.terms");
  const formatDay = useFormatDay();
  const { id, status, goalTetri, fundraisingStartsAt, school, pledgeAllowed } = round;
  return (
    <div className="flex flex-col items-start gap-4 xl:col-start-2 xl:rounded-2xl xl:border xl:bg-card xl:p-7">
      <RoundStatusBadge status={status} />
      {goalTetri !== null && (
        <p>
          <strong className="block text-[42px] leading-[1.15] tabular-nums xl:text-5xl xl:leading-[1.15]">
            {formatGel(goalTetri)}
          </strong>
          {tTerms("goalTetri")}
        </p>
      )}
      {status === "READY" && !school.suspended && fundraisingStartsAt && (
        <p>{t("starts", { day: formatDay(fundraisingStartsAt, { form: "on" }) })}</p>
      )}
      {pledgeAllowed && (
        <Button asChild size="lg" className="w-full xl:mt-2">
          <Link href={`/donate/${id}`}>{t("donate")}</Link>
        </Button>
      )}
    </div>
  );
}
