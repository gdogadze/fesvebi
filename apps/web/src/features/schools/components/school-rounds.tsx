import { formatGel } from "@fesvebi/shared/money";
import type { PublicSchool } from "@fesvebi/shared/public-school";
import type { PublicRoundListItem } from "@fesvebi/shared/rounds/public-round";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { DonationProgress } from "@/features/rounds/components/donation-progress";
import { RoundStatusBadge } from "@/features/rounds/components/round-status-badge";
import { useFormatDay } from "@/lib/format-day";

/** The public rounds of a school: a card for those that wait for money, a row for the others. */
export function SchoolRounds({ school: { rounds, suspended } }: { school: PublicSchool }) {
  const t = useTranslations("rounds");
  if (rounds.length === 0) return null;
  return (
    <section
      aria-labelledby="school-rounds"
      className="flex flex-col gap-4 text-[17px] leading-normal wrap-anywhere"
    >
      <h2 id="school-rounds" className="text-[26px] leading-tight font-bold">
        {t("title")}
      </h2>
      <ul className="flex flex-col gap-4">
        {rounds.map((round) =>
          round.status === "READY" || round.status === "FUNDRAISING" ? (
            <OpenRound key={round.id} round={round} isSchoolSuspended={suspended} />
          ) : (
            <OtherRound key={round.id} round={round} />
          ),
        )}
      </ul>
    </section>
  );
}

interface OpenRoundProps {
  round: PublicRoundListItem;
  isSchoolSuspended: boolean;
}

function OpenRound({ round, isSchoolSuspended }: OpenRoundProps) {
  const t = useTranslations("publicRound");
  const tTerms = useTranslations("rounds.terms");
  const formatDay = useFormatDay();
  const name = useRoundName(round);
  const { id, status, goalTetri, confirmedTetri, fundraisingStartsAt, fundraisingEndsAt } = round;
  const isCollecting = status === "FUNDRAISING";
  const nextDay = isCollecting ? fundraisingEndsAt : fundraisingStartsAt;
  return (
    <li className="flex flex-col items-start gap-3 rounded-2xl border bg-card p-5">
      <RoundStatusBadge status={status} />
      <h3 className="text-[21px] leading-[1.35] font-bold">{name}</h3>
      {goalTetri !== null && isCollecting && (
        <>
          <DonationProgress
            confirmedTetri={confirmedTetri}
            goalTetri={goalTetri}
            className="*:first:h-2.5"
          />
          <p>
            <strong className="text-xl tabular-nums">{formatGel(confirmedTetri)}</strong>{" "}
            {t("confirmedOf", { goal: formatGel(goalTetri) })}
          </p>
        </>
      )}
      {goalTetri !== null && !isCollecting && (
        <p>
          <strong className="text-xl tabular-nums">{formatGel(goalTetri)}</strong>{" "}
          {tTerms("goalTetri")}
        </p>
      )}
      {nextDay && !isSchoolSuspended && (
        <p className="text-base text-muted-foreground">
          {t(isCollecting ? "ends" : "starts", { day: formatDay(nextDay, { form: "on" }) })}
        </p>
      )}
      <Button
        asChild
        size="lg"
        variant={isCollecting ? "default" : "outline"}
        className="mt-1 w-full"
      >
        <Link href={`/rounds/${id}`}>
          <OpenText round={round} />
        </Link>
      </Button>
    </li>
  );
}

function OtherRound({ round }: { round: PublicRoundListItem }) {
  const name = useRoundName(round);
  return (
    <li className="flex flex-col items-start gap-1 border-t pt-4">
      <RoundStatusBadge status={round.status} />
      <h3 className="mt-1.5 text-[19px] leading-[1.35] font-bold">{name}</h3>
      <TextLink href={`/rounds/${round.id}`}>
        <OpenText round={round} />
      </TextLink>
    </li>
  );
}

function useRoundName({ program, number }: PublicRoundListItem) {
  return useTranslations("rounds")("fullName", { program: program.title, number });
}

/** Out of its place, for example in a list of links, the text also needs the name of the round. */
function OpenText({ round }: { round: PublicRoundListItem }) {
  const t = useTranslations("publicRound");
  const name = useRoundName(round);
  const hidden = (chunks: ReactNode) => <span className="sr-only">{chunks}</span>;
  return t.rich("open", { name, hidden });
}
