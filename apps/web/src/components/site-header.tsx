import Link from "next/link";
import { useTranslations } from "next-intl";
import { LogoMark } from "@/components/logo";

export function SiteHeader() {
  const t = useTranslations();
  return (
    <header className="border-b">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:rounded focus:bg-background focus:p-3 focus:underline"
      >
        {t("layout.skipToContent")}
      </a>
      <div className="mx-auto flex h-16 max-w-5xl items-center px-4">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2 text-2xl font-bold text-primary hover:text-primary-hover"
        >
          <LogoMark className="size-8.5" />
          {t("site.name")}
        </Link>
      </div>
    </header>
  );
}
