import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { QueryProvider } from "@/features/auth/components/query-provider";
import { InvitationPanel } from "@/features/invitations/components/invitation-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("invitation");
  return { title: t("title") };
}

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const t = await getTranslations("invitation");
  const { token } = await params;
  return (
    <div className="flex max-w-160 flex-col gap-4.5 text-[17px]">
      <PageTitle>{t("title")}</PageTitle>
      <QueryProvider>
        <InvitationPanel token={token} />
      </QueryProvider>
    </div>
  );
}
