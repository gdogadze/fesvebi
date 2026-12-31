import { useTimeZone, useTranslations } from "next-intl";

interface DayOptions {
  /** „15 იანვარი“, „15 იანვარს“ or „15 იანვრამდე“. */
  form?: "day" | "on" | "by";
  /** Writes the year always or never. Without it only a year that is not this one is written. */
  hasYear?: boolean;
  /** Puts the year first, as the form `on` always does. A date in a row of its own has it last. */
  isInSentence?: boolean;
}

/**
 * Writes a moment as a day, such as „10 იანვარი“, with the year when it is not this one. The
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

  return (
    moment: string | Date,
    { form = "day", hasYear, isInSentence = form === "on" }: DayOptions = {},
  ): string => {
    const { day, month, year } = partsOf(new Date(moment));
    const text = t(form, { day, month });
    if (!(hasYear ?? year !== partsOf(new Date()).year)) return text;
    // „15 იანვარს, 2027“ would break the sentence around it.
    return t(isInSentence ? "yearFirst" : "withYear", { day: text, year });
  };
}
