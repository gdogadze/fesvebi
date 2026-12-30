import type { SchoolRoundDto } from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { Note } from "@/components/note";
import { type RoundStage, RoundStages } from "@/features/rounds/components/round-stages";

type RoundState = Pick<
  SchoolRoundDto,
  "status" | "statusBeforeSuspend" | "statusReason" | "reviewNote"
>;

/** How far a round has come, and why it was stopped or returned to the school. */
export function RoundProgress({ round }: { round: RoundState }) {
  const t = useTranslations("rounds");
  const { status, statusReason, reviewNote } = round;
  const stage = stageOf(round);
  return (
    <>
      {stage && <RoundStages current={stage} />}
      {(status === "SUSPENDED" || status === "CANCELLED") && (
        <Note variant="warning">
          <p>{t(`stopped.${status}`)}</p>
          <p className="whitespace-pre-line">
            {t("stopped.reason", { reason: statusReason ?? "" })}
          </p>
        </Note>
      )}
      {status === "DRAFT" && reviewNote && (
        <Note variant="warning">
          <p className="font-semibold">{t("reviewNote")}</p>
          <p className="whitespace-pre-line">{reviewNote}</p>
        </Note>
      )}
    </>
  );
}

/** A suspended round waits at the stage to which it returns. A cancelled one goes nowhere. */
function stageOf({ status, statusBeforeSuspend }: RoundState): RoundStage | null {
  const stage = status === "SUSPENDED" ? statusBeforeSuspend : status;
  return stage === "SUSPENDED" || stage === "CANCELLED" ? null : stage;
}
