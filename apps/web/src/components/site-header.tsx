import Link from "next/link";
import { useTranslations } from "next-intl";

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
        <Link href="/" className="py-2 text-xl font-bold">
          {t("site.name")}
        </Link>
      </div>
    </header>
  );
}
