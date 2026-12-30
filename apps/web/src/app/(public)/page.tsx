import { useTranslations } from "next-intl";

export default function HomePage() {
  const t = useTranslations();
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-3xl font-bold text-balance sm:text-4xl">{t("home.title")}</h1>
      <p className="text-lg text-muted-foreground">{t("site.description")}</p>
    </div>
  );
}
