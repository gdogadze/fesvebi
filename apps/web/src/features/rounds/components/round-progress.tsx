import type { SchoolRoundDto } from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { Note } from "@/components/note";
import { type RoundStage, RoundStages } from "@/features/rounds/components/round-stages";
import { RoundStopNote } from "@/features/rounds/components/round-stop-note";

type RoundState = Pick<
  SchoolRoundDto,
  "status" | "statusBeforeSuspend" | "statusReason" | "reviewNote"
>;

/** How far a round has come, and why it was stopped or returned to the school. */
export function RoundProgress({ round }: { round: RoundState }) {
  const t = useTranslations("rounds");
  const { status, reviewNote } = round;
  const stage = stageOf(round);
  return (
    <>
      {stage && <RoundStages current={stage} />}
      <RoundStopNote round={round} />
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
