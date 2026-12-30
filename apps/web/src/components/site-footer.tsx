import Link from "next/link";
import { useTranslations } from "next-intl";

export function SiteFooter() {
  const t = useTranslations();
  const pages = [
    { href: "/about", label: t("about.title") },
    { href: "/privacy", label: t("privacy.title") },
    { href: "/terms", label: t("terms.title") },
  ];
  return (
    <footer className="bg-foreground text-base text-background">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-7 lg:px-20 lg:py-9">
        <p>{t("layout.footer")}</p>
        <nav aria-label={t("layout.footerNav")} className="flex flex-wrap gap-x-5 gap-y-1">
          {pages.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              // The ring of the theme has the colour of the footer.
              className="flex min-h-11 items-center rounded-md underline outline-none focus-visible:ring-3 focus-visible:ring-background"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
