import { useTranslations } from "next-intl";

/** The first link of every page. It leads to the element with the ID `content`. */
export function SkipLink() {
  const t = useTranslations("layout");
  return (
    <a
      href="#content"
      className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded focus:bg-background focus:p-3 focus:underline"
    >
      {t("skipToContent")}
    </a>
  );
}
