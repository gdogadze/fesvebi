"use client";

import type { PledgeCreatedDto } from "@fesvebi/api-client";
import { ROUND_NOT_ACCEPTING_PLEDGES } from "@fesvebi/shared/pledge";
import { RECIPIENT_NOT_VERIFIED } from "@fesvebi/shared/recipient";
import { type PublicRound, ROUND_NOT_FOUND } from "@fesvebi/shared/rounds/public-round";
import { SCHOOL_SUSPENDED } from "@fesvebi/shared/school";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { PageTitle } from "@/components/page-title";
import { TextLink } from "@/components/text-link";
import { PledgeForm } from "@/features/pledge/components/pledge-form";
import { TransferInstructions } from "@/features/pledge/components/transfer-instructions";
import { apiErrorCode } from "@/lib/api-error";

const REFUSALS = [
  ROUND_NOT_ACCEPTING_PLEDGES,
  RECIPIENT_NOT_VERIFIED,
  SCHOOL_SUSPENDED,
  ROUND_NOT_FOUND,
] as const;
type Refusal = (typeof REFUSALS)[number];

/** Why the round takes no pledges, or `undefined` when the request failed for another reason. */
function refusalOf(error: unknown): Refusal | undefined {
  const code = apiErrorCode(error);
  return REFUSALS.find((refusal) => refusal === code);
}

/** The same for a page that is opened when the round already takes none. */
function closedReasonOf({ status, school, recipientVerified }: PublicRound): Refusal {
  if (school.suspended) return SCHOOL_SUSPENDED;
  const waitsForVerification = status === "FUNDRAISING" && !recipientVerified;
  return waitsForVerification ? RECIPIENT_NOT_VERIFIED : ROUND_NOT_ACCEPTING_PLEDGES;
}

/** The screen `donate` and after it `donate-instructions`. */
export function DonatePanel({ round }: { round: PublicRound }) {
  const t = useTranslations("donate");
  const tErrors = useTranslations("errors");
  const [pledge, setPledge] = useState<PledgeCreatedDto | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  if (pledge) {
    return <TransferInstructions round={round} pledge={pledge} statusUrl={pledge.statusUrl} />;
  }

  // The page is cached, so the API can refuse although the round was open.
  if (refusal || !round.pledgeAllowed) {
    return (
      <>
        <PageTitle key="closed" takesFocus={refusal !== null}>
          {t("closedTitle")}
        </PageTitle>
        <Note variant="warning">{tErrors(refusal ?? closedReasonOf(round))}</Note>
        <TextLink href={`/rounds/${round.id}`}>{t("openRound")}</TextLink>
      </>
    );
  }
  return (
    <>
      <PageTitle>{t("title")}</PageTitle>
      <PledgeForm
        round={round}
        onCreated={setPledge}
        onFailed={(error) => {
          const code = refusalOf(error);
          if (code) setRefusal(code);
        }}
      />
    </>
  );
}
