import Link from "next/link";
import { useTranslations } from "next-intl";
import { SiteFrame } from "@/components/site-frame";

export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <SiteFrame>
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("description")}</p>
        <Link href="/" className="inline-block py-2 underline underline-offset-4">
          {t("homeLink")}
        </Link>
      </div>
    </SiteFrame>
  );
}
