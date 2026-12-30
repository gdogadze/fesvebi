import Link from "next/link";
import { useTranslations } from "next-intl";
import { LogoMark } from "@/components/logo";

/** The logo with the name of the site. Leads to the home page. */
export function SiteLink() {
  const t = useTranslations("site");
  return (
    <Link
      href="/"
      className="flex min-h-11 items-center gap-2 text-2xl font-bold text-primary hover:text-primary-hover"
    >
      <LogoMark className="size-8.5" />
      {t("name")}
    </Link>
  );
}
