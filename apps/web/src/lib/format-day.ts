import { useTimeZone, useTranslations } from "next-intl";

interface DayOptions {
  /** „15 იანვარი“, „15 იანვარს“ or „15 იანვრამდე“. */
  form?: "day" | "on" | "by";
  /** Writes the year always, also when it is this one. */
  hasYear?: boolean;
}

/**
 * Writes a moment as a day, such as „10 იანვარი“, and adds the year when it is not this one. The
 * names of the months are in `ka.json`, because Chrome has no Georgian in `Intl` and would use the
 * language of the browser.
 */
export function useFormatDay() {
  const t = useTranslations("date");
  const timeZone = useTimeZone();

  function partsOf(moment: Date) {
    const format = new Intl.DateTimeFormat("en", {
      timeZone,
      day: "numeric",
      month: "numeric",
      year: "numeric",
    });
    const parts = format.formatToParts(moment);
    const valueOf = (type: "day" | "month" | "year") =>
      parts.find((part) => part.type === type)?.value ?? "";
    return { day: valueOf("day"), month: valueOf("month"), year: valueOf("year") };
  }

  return (moment: string | Date, { form = "day", hasYear = false }: DayOptions = {}): string => {
    const { day, month, year } = partsOf(new Date(moment));
    const text = t(form, { day, month });
    return !hasYear && year === partsOf(new Date()).year
      ? text
      : t("withYear", { day: text, year });
  };
}
