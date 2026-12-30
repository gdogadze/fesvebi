import type { PublicRound } from "@fesvebi/shared/rounds/public-round";
import { useTranslations } from "next-intl";
import { Note } from "@/components/note";
import { TextLink } from "@/components/text-link";
import { PublicRoundDates } from "@/features/rounds/components/public-round-dates";
import { PublicRoundSummary } from "@/features/rounds/components/public-round-summary";
import { PublicRoundTerms } from "@/features/rounds/components/public-round-terms";
import { RoundStopNote } from "@/features/rounds/components/round-stop-note";

/** The screens `round` and, from 1280 px, `round-desktop`. */
export function PublicRoundPage({ round }: { round: PublicRound }) {
  const t = useTranslations("rounds");
  const tSchools = useTranslations("schools");
  const { school, program, number } = round;
  return (
    <div className="flex max-w-160 flex-col gap-5.5 text-[17px] leading-normal wrap-anywhere xl:max-w-none xl:gap-10">
      {school.suspended && <Note variant="warning">{tSchools("suspended")}</Note>}
      <RoundStopNote round={round} />
      <div className="flex flex-col gap-1.5 xl:gap-2">
        <TextLink href={`/schools/${school.slug}`}>{school.name}</TextLink>
        <h1 className="text-[32px] leading-[1.15] font-bold tracking-[-0.01em] xl:text-[52px] xl:leading-[1.12]">
          {t("fullName", { program: program.title, number })}
        </h1>
        <p className="mt-1.5 max-w-160 whitespace-pre-line">{program.description}</p>
      </div>
      <div className="flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start xl:gap-18">
        <PublicRoundSummary round={round} />
        <div className="flex flex-col gap-9.5 xl:col-start-1 xl:row-start-1 xl:gap-12">
          <PublicRoundDates round={round} />
          <PublicRoundTerms round={round} />
        </div>
      </div>
    </div>
  );
}
