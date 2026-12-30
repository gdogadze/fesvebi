import { formatGel } from "@fesvebi/shared/money";
import type { PublicRound } from "@fesvebi/shared/rounds/public-round";
import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Note } from "@/components/note";
import { type Term, TermList } from "@/features/rounds/components/term-list";

/** What the school has promised to the donors, and who receives and pays out the money. */
export function PublicRoundTerms({ round }: { round: PublicRound }) {
  const t = useTranslations("publicRound");
  const tTerms = useTranslations("rounds.terms");
  const tTypes = useTranslations("recipients.types");
  const { minScholarshipNetTetri, termsLocked } = round;

  const strong = (chunks: ReactNode) => <strong>{chunks}</strong>;
  const organization = (recipient: PublicRound["recipient"]) =>
    recipient &&
    t.rich("organization", { name: recipient.legalName, type: tTypes(recipient.type), strong });

  const terms: Term[] = [
    [tTerms("recipientId"), organization(round.recipient)],
    [tTerms("disburserId"), organization(round.disburser)],
    [
      tTerms("minScholarshipNetTetri"),
      minScholarshipNetTetri !== null &&
        t.rich("inHand", {
          amount: formatGel(minScholarshipNetTetri),
          strong: (chunks) => <strong className="tabular-nums">{chunks}</strong>,
        }),
    ],
    [tTerms("selectionCriteria"), round.selectionCriteria],
    [tTerms("eligibleGroup"), round.eligibleGroup],
    [tTerms("allocationRule"), round.allocationRule],
    [tTerms("taxNote"), round.taxNote],
    [tTerms("feePolicy"), round.feePolicy],
    [t("remainder"), round.refundPolicy],
  ];
  // Only a round that was cancelled as a draft lacks some, and nobody will fill them in.
  const filled = terms.filter(([, value]) => Boolean(value));
  if (filled.length === 0) return null;

  return (
    <section aria-labelledby="round-terms" className="flex flex-col gap-4 xl:gap-6">
      <h2 id="round-terms" className="text-[26px] leading-tight font-bold xl:text-[28px]">
        {t("terms")}
      </h2>
      {termsLocked && <Note icon={Lock}>{t("locked")}</Note>}
      <TermList terms={filled} />
    </section>
  );
}
