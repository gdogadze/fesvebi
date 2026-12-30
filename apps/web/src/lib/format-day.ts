import { useTimeZone, useTranslations } from "next-intl";

/**
 * Writes a moment as a day, such as „10 იანვარი“. The names of the months are in `ka.json`,
 * because Chrome has no Georgian in `Intl` and would use the language of the browser.
 */
export function useFormatDay() {
  const t = useTranslations("date");
  const timeZone = useTimeZone();
  return (moment: string): string => {
    const format = new Intl.DateTimeFormat("en", { timeZone, day: "numeric", month: "numeric" });
    const parts = format.formatToParts(new Date(moment));
    const valueOf = (type: "day" | "month") => parts.find((part) => part.type === type)?.value;
    return t("day", { day: valueOf("day") ?? "", month: valueOf("month") ?? "" });
  };
}
