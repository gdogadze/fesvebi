import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** The colours of `components` in docs/design. Green is only for money that has arrived. */
const COLORS: Record<RoundStatus, string> = {
  DRAFT: "bg-muted",
  IN_REVIEW: "bg-muted",
  READY: "bg-muted",
  FUNDRAISING: "bg-accent text-primary",
  DISBURSING: "bg-confirmed-muted text-confirmed",
  CLOSED: "bg-foreground text-background",
  SUSPENDED: "bg-warning-muted text-destructive",
  CANCELLED: "bg-warning-muted text-destructive",
};

export function RoundStatusBadge({ status }: { status: RoundStatus }) {
  const t = useTranslations("rounds.statuses");
  return (
    <span
      className={cn(
        "inline-block rounded-[8px] px-2.75 py-0.75 text-[15px] leading-6 font-semibold whitespace-nowrap",
        COLORS[status],
      )}
    >
      {t(status)}
    </span>
  );
}
