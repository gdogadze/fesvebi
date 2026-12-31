"use client";

import { formatGel } from "@fesvebi/shared/money";
import { type PledgeStatusResponse, transferDeadline } from "@fesvebi/shared/pledge";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { PledgeSteps } from "@/features/pledge/components/pledge-steps";
import { TransferInstructions } from "@/features/pledge/components/transfer-instructions";

interface PledgeStatusProps {
  pledge: PledgeStatusResponse;
  /** This page. */
  statusUrl: string;
}

/** The screens `pledge-pending` and `pledge-confirmed`, and the same page for the other states. */
export function PledgeStatus({ pledge, statusUrl }: PledgeStatusProps) {
  const t = useTranslations("pledgeStatus");
  const tRounds = useTranslations("rounds");
  const [isTransferring, setIsTransferring] = useState(false);
  const { referenceCode, school, round, transferInstructions, transferBlock, confirmation } =
    pledge;
  // The scheduled job marks a pledge as expired later than the last day for its transfer.
  const isOver = transferBlock === "DEADLINE_PASSED";
  const status = isOver ? "EXPIRED" : pledge.status;
  const roundPath = `/rounds/${round.id}`;

  if (isTransferring && transferInstructions) {
    return (
      <TransferInstructions
        round={round}
        pledge={{ ...pledge, transferInstructions }}
        statusUrl={statusUrl}
      />
    );
  }
  return (
    <div className="flex flex-col gap-8.5 wrap-anywhere">
      <div className="flex flex-col gap-2.5">
        <p className="font-semibold text-muted-foreground">{t("code", { code: referenceCode })}</p>
        <h1 className="text-[32px] leading-[1.15] font-bold tracking-[-0.01em]">
          {t(`titles.${status}`)}
        </h1>
        <p className="text-[19px]">
          {t.rich("summary", {
            amount: formatGel(confirmation?.receivedTetri ?? pledge.amountTetri),
            school: school.name,
            round: tRounds("name", { number: round.number }),
            strong: (text) => <strong className="tabular-nums">{text}</strong>,
            link: (text) => (
              <Link
                href={roundPath}
                className="rounded-md text-primary underline underline-offset-4 outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {text}
              </Link>
            ),
          })}
        </p>
      </div>
      <PledgeSteps
        status={status}
        confirmation={confirmation}
        createdAt={pledge.createdAt}
        deadline={transferDeadline(
          new Date(pledge.expiresAt),
          round.fundraisingEndsAt ?? new Date(pledge.expiresAt),
        )}
      />
      <div className="flex flex-col gap-4">
        {status === "PENDING" ? (
          <>
            {transferInstructions && (
              <Button size="lg" className="w-full" onClick={() => setIsTransferring(true)}>
                {t("instructions")}
              </Button>
            )}
            {transferBlock && !isOver && (
              <Note variant="warning">{t(`blocked.${transferBlock}`)}</Note>
            )}
            <p>{t("alreadyTransferred")}</p>
          </>
        ) : (
          <Button asChild size="lg" className="w-full">
            <Link href={roundPath}>{t("openRound")}</Link>
          </Button>
        )}
        {status === "EXPIRED" && <p>{t("transferredInTime")}</p>}
        {status === "CONFIRMED" && <Note>{t("notReceipt")}</Note>}
      </div>
    </div>
  );
}
