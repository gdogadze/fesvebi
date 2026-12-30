import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { useTranslations } from "next-intl";
import { Note } from "@/components/note";

interface RoundStopNoteProps {
  round: { status: RoundStatus; statusReason: string | null };
}

/** Says that a round was suspended or cancelled, and why. Any other round has no such note. */
export function RoundStopNote({ round: { status, statusReason } }: RoundStopNoteProps) {
  const t = useTranslations("rounds.stopped");
  if (status !== "SUSPENDED" && status !== "CANCELLED") return null;
  return (
    <Note variant="warning">
      <p>{t(status)}</p>
      <p className="whitespace-pre-line">{t("reason", { reason: statusReason ?? "" })}</p>
    </Note>
  );
}
