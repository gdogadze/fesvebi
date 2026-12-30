import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QueryProvider } from "@/features/auth/components/query-provider";
import { SchoolApplicationPanel } from "@/features/onboarding/components/school-application-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("schoolApplication");
  return { title: t("title") };
}

export default function SchoolApplicationPage() {
  return (
    <div className="flex max-w-160 flex-col gap-4 text-[17px]">
      <QueryProvider>
        <SchoolApplicationPanel />
      </QueryProvider>
    </div>
  );
}
