import Link from "next/link";
import { useTranslations } from "next-intl";
import { PageTitle } from "@/components/page-title";
import { SiteFrame } from "@/components/site-frame";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <SiteFrame>
      {/* The line comes out of the header, so the space above the content is taken back. */}
      <div className="-mt-5 flex max-w-160 flex-col gap-4.5 text-[17px] leading-normal lg:-mt-8">
        <svg aria-hidden="true" viewBox="0 0 342 190" fill="none" className="w-full max-w-[342px]">
          <path d="M22 0V60C22 96 44 104 76 104H128" strokeWidth="10" className="stroke-primary" />
          <path
            d="M146 104H214C262 104 292 122 292 164"
            strokeWidth="4"
            strokeDasharray="2 9"
            strokeLinecap="round"
            className="stroke-input"
          />
          <circle cx="292" cy="176" r="9" strokeWidth="4" className="stroke-input" />
        </svg>
        <PageTitle>{t("title")}</PageTitle>
        <p>{t("description")}</p>
        <Button asChild size="lg" className="h-auto min-h-14 py-2 whitespace-normal sm:self-start">
          <Link href="/">{t("homeLink")}</Link>
        </Button>
      </div>
    </SiteFrame>
  );
}
