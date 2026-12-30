import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const STEPS = ["draft", "review", "ready"] as const;

/** What happens to a draft: the line of dots leads to the steps that are still to come. */
export function RoundNextSteps() {
  const t = useTranslations("rounds.next");
  return (
    <section
      aria-labelledby="next-steps-title"
      className="flex flex-col gap-4.5 rounded-2xl border bg-card p-6"
    >
      <h2 id="next-steps-title" className="text-[19px] leading-tight font-bold">
        {t("title")}
      </h2>
      <ol>
        {STEPS.map((step, index) => (
          <li
            key={step}
            aria-current={index === 0 ? "step" : undefined}
            className="group relative pb-5 pl-15 last:pb-0"
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-5 border-l-4 border-dotted border-input group-last:hidden"
            />
            <span
              aria-hidden="true"
              className={cn(
                "absolute -top-0.5 left-1 size-9 rounded-full border-4 bg-card",
                index === 0 ? "border-primary" : "border-input",
              )}
            />
            <h3 className="mb-1 text-[17px] leading-[1.4] font-bold">{t(`${step}.title`)}</h3>
            <p className="text-[15px] text-muted-foreground">{t(`${step}.text`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
