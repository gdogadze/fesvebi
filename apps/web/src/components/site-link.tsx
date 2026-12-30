import Link from "next/link";
import { useTranslations } from "next-intl";
import { LogoMark } from "@/components/logo";
import { cn } from "@/lib/utils";

/** The logo with the name of the site. Leads to the home page. The mark grows with the text. */
export function SiteLink({ className }: { className?: string }) {
  const t = useTranslations("site");
  return (
    <Link
      href="/"
      className={cn(
        "flex min-h-11 items-center gap-[0.33em] rounded-md text-2xl font-bold text-primary outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <LogoMark className="size-[1.42em]" />
      {t("name")}
    </Link>
  );
}
