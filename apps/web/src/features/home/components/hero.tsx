import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function Hero() {
  const t = useTranslations("home");
  return (
    <section className="flex flex-col gap-4.5 xl:items-start xl:gap-6.5">
      <h1 className="text-[43px] leading-[1.12] font-bold tracking-[-0.01em] xl:text-[74px] xl:leading-[1.1] xl:tracking-[-0.015em]">
        {t("title")}
      </h1>
      <p className="max-w-125 text-lg leading-normal xl:text-[21px]">{t("intro")}</p>
      <Button asChild size="lg" className="mt-1.5 xl:mt-0 xl:h-16 xl:px-12 xl:text-xl">
        <Link href="/schools">{t("chooseSchool")}</Link>
      </Button>
    </section>
  );
}
