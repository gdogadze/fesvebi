import { type SchoolRoundDto, schoolRoundsTransition } from "@fesvebi/api-client";
import { allowedTransitions } from "@fesvebi/shared/rounds/transitions";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Note } from "@/components/note";
import { QuestionDialog } from "@/components/question-dialog";
import { Button } from "@/components/ui/button";
import { RoundStop } from "@/features/rounds/components/round-stop";
import { useTransitionErrorText } from "@/features/rounds/transition-error";
import { useSchoolRole } from "@/features/school/school-role";

interface RoundActionsProps {
  round: SchoolRoundDto;
  /** The caller shows the changed round with a new instance, which has no open dialog. */
  onChanged: (round: SchoolRoundDto) => void;
}

/** What the user may do with the round now. Closing it comes with the final report. */
export function RoundActions({ round: { id, status }, onChanged }: RoundActionsProps) {
  const t = useTranslations("rounds.transitions");
  const errorText = useTransitionErrorText();
  const role = useSchoolRole();
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function move(to: RoundStatus, reason?: string) {
    onChanged(await schoolRoundsTransition(id, { to, reason }));
  }

  async function moveAtOnce(to: "IN_REVIEW" | "FUNDRAISING") {
    setIsPending(true);
    setFailure(null);
    try {
      await move(to);
    } catch (error) {
      setFailure(errorText(error, t(`${to}.failed`)));
      setIsPending(false);
    }
  }

  function action(to: RoundStatus) {
    switch (to) {
      case "IN_REVIEW":
      case "FUNDRAISING":
        return (
          <ActionButton
            key={to}
            size="sm"
            isBlocked={isPending}
            onClick={() => void moveAtOnce(to)}
          >
            {t(isPending ? `${to}.pending` : `${to}.action`)}
          </ActionButton>
        );
      case "DISBURSING":
        return (
          <QuestionDialog
            key={to}
            trigger={
              <Button variant="outline" size="sm">
                {t("DISBURSING.action")}
              </Button>
            }
            title={t("DISBURSING.title")}
            text={t("DISBURSING.text")}
            action={{ label: t("DISBURSING.action"), pending: t("DISBURSING.pending") }}
            failed={t("DISBURSING.failed")}
            onConfirm={() => move(to)}
          />
        );
      case "SUSPENDED":
        return (
          <RoundStop
            key={to}
            to={to}
            size="sm"
            isBlocked={isPending}
            onConfirm={(reason) => move(to, reason)}
          />
        );
      default:
        return null;
    }
  }

  return (
    <div className="empty:hidden">
      <div className="flex flex-wrap gap-3 empty:hidden">
        {allowedTransitions(status, role).map(({ to }) => action(to))}
      </div>
      <div aria-live="polite">
        {failure && (
          <div className="max-w-160 pt-5">
            <Note variant="warning">{failure}</Note>
          </div>
        )}
      </div>
    </div>
  );
}
