import { useTranslations } from "next-intl";

export function SiteFooter() {
  const t = useTranslations("layout");
  return (
    <footer className="border-t">
      <p className="mx-auto max-w-5xl px-4 py-6 text-sm text-muted-foreground">{t("footer")}</p>
    </footer>
  );
}
