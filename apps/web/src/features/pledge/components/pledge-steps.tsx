import { formatGel } from "@fesvebi/shared/money";
import type { PledgeStatus, PledgeStatusResponse } from "@fesvebi/shared/pledge";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useFormatDay } from "@/lib/format-day";
import { cn } from "@/lib/utils";

/** `sent`: the donor has done it, but no money is confirmed. `stopped`: nothing comes after it. */
type StepState = "sent" | "confirmed" | "current" | "future" | "ended" | "stopped";

const DOTS: Record<StepState, string> = {
  sent: "bg-primary",
  confirmed: "bg-confirmed",
  current: "border-4 border-primary bg-background",
  future: "border-4 border-input bg-background",
  ended: "bg-muted-foreground",
  stopped: "border-4 border-muted-foreground bg-background",
};

const DOTTED_LINE = "left-5 border-l-4 border-dotted border-input";
/** The line after a step. After the others comes only a step that is still to come. */
const LINES: Partial<Record<StepState, string>> = {
  sent: "left-[17px] border-l-10 border-dashed border-primary",
  confirmed: "left-[17px] border-l-10 border-confirmed",
  ended: "left-5 border-l-4 border-dashed border-muted-foreground",
};

const HAS_CHECK: StepState[] = ["sent", "confirmed", "ended"];

interface Step {
  title: string;
  text?: ReactNode;
  state: StepState;
}

interface PledgeStepsProps {
  status: PledgeStatus;
  /** The donor must not transfer the money now, so nothing here tells how to. */
  isBlocked: boolean;
  /** Only for a confirmed pledge. */
  confirmation: PledgeStatusResponse["confirmation"];
  createdAt: string;
  /** The last moment for the transfer. */
  deadline: Date;
}

/** The way of the money. It is green only after the accountant has confirmed it. */
export function PledgeSteps({
  status,
  isBlocked,
  confirmation,
  createdAt,
  deadline,
}: PledgeStepsProps) {
  const t = useTranslations("pledgeStatus.steps");
  const formatDay = useFormatDay();
  const created = { title: t("created"), text: formatDay(createdAt, { hasYear: true }) };

  const steps: Record<PledgeStatus, Step[]> = {
    PENDING: [
      { ...created, state: "sent" },
      {
        title: t("transfer"),
        text:
          !isBlocked &&
          t("transferText", { day: formatDay(deadline, { form: "by", isInSentence: true }) }),
        state: "current",
      },
      { title: t("confirmation"), text: t("confirmationText"), state: "future" },
    ],
    CONFIRMED: [
      { ...created, state: "confirmed" },
      {
        title: t("received"),
        text:
          confirmation &&
          t("receivedText", { day: formatDay(confirmation.bankDate, { hasYear: true }) }),
        state: "confirmed",
      },
      {
        title: t("confirmed"),
        text:
          confirmation &&
          t.rich("confirmedText", {
            amount: formatGel(confirmation.receivedTetri),
            nums: (text) => <span className="tabular-nums">{text}</span>,
          }),
        state: "confirmed",
      },
      { title: t("disbursement"), text: t("disbursementText"), state: "future" },
    ],
    EXPIRED: [
      { ...created, state: "ended" },
      {
        title: t("stopped"),
        text: t("expiredText", { day: formatDay(deadline, { hasYear: true }) }),
        state: "stopped",
      },
    ],
    CANCELLED: [
      { ...created, state: "ended" },
      { title: t("stopped"), text: t("cancelledText"), state: "stopped" },
    ],
  };
  const shown = steps[status];

  return (
    <ol>
      {shown.map(({ title, text, state }, index) => (
        <li
          key={title}
          aria-current={state === "current" ? "step" : undefined}
          className="group relative pb-7.5 pl-15 last:pb-0"
        >
          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-y-0 group-last:hidden",
              shown[index + 1]?.state === "future" ? DOTTED_LINE : LINES[state],
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              "absolute -top-0.5 left-1 flex size-9 items-center justify-center rounded-full",
              DOTS[state],
            )}
          >
            {HAS_CHECK.includes(state) && (
              <Check strokeWidth={3} className="size-5 text-background" />
            )}
          </span>
          <h2 className="mb-1 text-xl leading-[1.4] font-bold">{title}</h2>
          {text && <p className="text-base text-muted-foreground">{text}</p>}
        </li>
      ))}
    </ol>
  );
}
