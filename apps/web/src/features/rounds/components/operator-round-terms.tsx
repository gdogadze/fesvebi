import type { OperatorRoundPageDtoItemsItem } from "@fesvebi/api-client";
import { formatGel } from "@fesvebi/shared/money";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { DetailRow } from "@/components/item-detail";
import { VerificationStatus } from "@/features/recipients/components/verification-status";
import { useFormatDay } from "@/lib/format-day";

type OperatorRound = OperatorRoundPageDtoItemsItem;

/** Everything that the school has promised for the round, and who receives and pays the money. */
export function OperatorRoundTerms({ round }: { round: OperatorRound }) {
  const t = useTranslations("operatorRounds");
  const tRounds = useTranslations("rounds");
  const formatDay = useFormatDay();
  const { fundraisingStartsAt, fundraisingEndsAt, previousRoundNumber } = round;

  const amount = (tetri: string) => (
    <strong className="tabular-nums">{formatGel(BigInt(tetri))}</strong>
  );
  const text = (value: string | null) =>
    value && <span className="whitespace-pre-line">{value}</span>;
  const day = (value: string | null) => value && formatDay(value, { hasYear: true });
  const yearOf = (value: string) => value.slice(0, 4);

  const rows: [name: string, value: ReactNode][] = [
    [tRounds("columns.goal"), round.goalTetri && amount(round.goalTetri)],
    [
      t("minScholarship"),
      round.minScholarshipNetTetri && (
        <>
          {amount(round.minScholarshipNetTetri)} {t("inHand")}
        </>
      ),
    ],
    [tRounds("terms.recipientId"), round.recipient && <Recipient recipient={round.recipient} />],
    [tRounds("terms.disburserId"), round.disburser && <Recipient recipient={round.disburser} />],
    [tRounds("terms.selectionCriteria"), text(round.selectionCriteria)],
    [tRounds("terms.eligibleGroup"), text(round.eligibleGroup)],
    [tRounds("terms.allocationRule"), text(round.allocationRule)],
    [
      tRounds("columns.fundraising"),
      fundraisingStartsAt &&
        fundraisingEndsAt &&
        tRounds("period", {
          start: formatDay(fundraisingStartsAt, {
            hasYear: yearOf(fundraisingStartsAt) !== yearOf(fundraisingEndsAt),
          }),
          end: formatDay(fundraisingEndsAt, { hasYear: true }),
        }),
    ],
    [t("disbursementDeadline"), day(round.disbursementDeadline)],
    [t("carryoverDeadline"), day(round.carryoverDeadline)],
    [tRounds("terms.taxNote"), text(round.taxNote)],
    [tRounds("terms.refundPolicy"), text(round.refundPolicy)],
    [tRounds("terms.feePolicy"), text(round.feePolicy)],
  ];
  // Nobody will fill in what a cancelled round lacks.
  const shown = round.status === "CANCELLED" ? rows.filter(([, value]) => Boolean(value)) : rows;

  return (
    <section aria-labelledby="terms-title" className="@container flex flex-col gap-3.5">
      <h2 id="terms-title" className="text-[22px] leading-tight font-bold">
        {t("terms")}
      </h2>
      <dl className="wrap-anywhere">
        <DetailRow name={t("school")}>{round.school.name}</DetailRow>
        {shown.map(([name, value]) => (
          <DetailRow key={name} name={name}>
            {value ?? tRounds("notSet")}
          </DetailRow>
        ))}
        {previousRoundNumber !== null && (
          <DetailRow name={tRounds("terms.previousRoundId")}>
            {tRounds("name", { number: previousRoundNumber })}
          </DetailRow>
        )}
      </dl>
    </section>
  );
}

function Recipient({ recipient }: { recipient: NonNullable<OperatorRound["recipient"]> }) {
  const t = useTranslations("rounds.terms");
  const tTypes = useTranslations("recipients.types");
  const { legalName, type, verifiedAt } = recipient;
  return (
    <>
      <p>{t("recipientOption", { name: legalName, type: tTypes(type) })}</p>
      <VerificationStatus isVerified={verifiedAt !== null} />
    </>
  );
}
