import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Money on its way is Beet and dashed, confirmed money is Leaf and solid (docs/design). */
const LINES = {
  start: "border-primary",
  onItsWay: "border-dashed border-primary",
  confirmed: "border-confirmed",
};

interface StepProps {
  number: number;
  /** The line from this step to the next one. */
  line?: keyof typeof LINES;
  isConfirmed?: boolean;
  title: string;
  text: string;
  children?: ReactNode;
}

function Step({ number, line, isConfirmed = false, title, text, children }: StepProps) {
  return (
    <li className="relative pb-8.5 pl-16 last:pb-10 xl:pb-10 xl:pl-15 xl:last:pb-14">
      {line && (
        <span
          aria-hidden="true"
          className={cn("absolute inset-y-0 left-[17px] border-l-10", LINES[line])}
        />
      )}
      <span
        aria-hidden="true"
        className={cn(
          "absolute -top-0.5 left-1 flex size-9 items-center justify-center rounded-full font-bold text-primary-foreground",
          isConfirmed ? "bg-confirmed" : "bg-primary",
        )}
      >
        {number}
      </span>
      <h2 className="mb-1 text-[22px] leading-[1.3] font-bold xl:text-2xl xl:leading-[1.4]">
        {title}
      </h2>
      <p>{text}</p>
      {children}
    </li>
  );
}

/**
 * How a donation works: a line that grows out of the lari sign and joins the steps. With
 * `leadsToSchools` it goes on below the last step, to the schools.
 */
export function MoneyPath({ leadsToSchools }: { leadsToSchools: boolean }) {
  const t = useTranslations("home");
  return (
    <section
      aria-label={t("howItWorks")}
      className="pt-11 text-[17px] leading-normal xl:pt-0 xl:text-lg"
    >
      <div className="flex gap-6.5 xl:gap-10">
        <svg
          aria-hidden="true"
          width="150"
          height="212"
          viewBox="0 0 150 212"
          fill="none"
          strokeWidth="10"
          className="shrink-0 self-end stroke-primary xl:hidden"
        >
          <path d="M142 78C142 40 116 18 86 18C52 18 28 44 28 80C28 112 50 138 84 138" />
          <path d="M72 4V80M100 4V80" />
          <path d="M142 138H58C36 138 22 150 22 172V212" />
        </svg>
        <svg
          aria-hidden="true"
          width="212"
          height="262"
          viewBox="0 0 212 262"
          fill="none"
          strokeWidth="10"
          className="hidden shrink-0 self-end stroke-primary xl:block"
        >
          <path d="M206 108C206 52 170 21 124 21C74 21 38 60 38 112C38 160 72 198 122 198" />
          <path d="M104 4V112M144 4V112" />
          <path d="M206 198H70C38 198 22 212 22 240V262" />
        </svg>
        <p className="max-w-60 pt-3.5 text-base leading-[1.45] text-muted-foreground xl:pt-6 xl:text-lg xl:leading-normal">
          {t("noCustody")}
        </p>
      </div>
      <ol>
        <Step
          number={1}
          line="start"
          title={t("steps.choose.title")}
          text={t("steps.choose.text")}
        />
        <Step
          number={2}
          line="onItsWay"
          title={t("steps.transfer.title")}
          text={t("steps.transfer.text")}
        >
          <p className="mt-3 inline-block rounded-[10px] bg-accent px-3.5 py-2 text-base xl:mt-3.5 xl:text-[17px]">
            {t.rich("code", {
              strong: (chunks) => <strong className="font-bold tracking-[0.04em]">{chunks}</strong>,
            })}
          </p>
        </Step>
        <Step
          number={3}
          line="confirmed"
          isConfirmed
          title={t("steps.confirm.title")}
          text={t("steps.confirm.text")}
        />
        <Step
          number={4}
          line={leadsToSchools ? "confirmed" : undefined}
          isConfirmed
          title={t("steps.report.title")}
          text={t("steps.report.text")}
        />
      </ol>
    </section>
  );
}
