import type { PledgeStatus } from "@fesvebi/shared/pledge";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface Line {
  color: string;
  path: string;
  width: number;
  dashes?: string;
}

/** Nobody waits for the money any more. */
const STOPPED: Line = { color: "text-muted-foreground", path: "M0 4H12M28 4H40", width: 4 };

const LINES: Record<PledgeStatus, Line> = {
  PENDING: { color: "text-primary", path: "M0 4H40", width: 8, dashes: "10 5" },
  CONFIRMED: { color: "text-confirmed", path: "M0 4H40", width: 8 },
  EXPIRED: STOPPED,
  CANCELLED: STOPPED,
};

/** The status of a donation in a list: a piece of the line with its text. */
export function PledgeStatusLine({ status }: { status: PledgeStatus }) {
  const t = useTranslations("pledgeStatus.short");
  const { color, path, width, dashes } = LINES[status];
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-base font-semibold", color)}>
      <svg aria-hidden="true" viewBox="0 0 40 8" fill="none" className="h-2 w-10 shrink-0">
        <path d={path} stroke="currentColor" strokeWidth={width} strokeDasharray={dashes} />
      </svg>
      {t(status)}
    </span>
  );
}
