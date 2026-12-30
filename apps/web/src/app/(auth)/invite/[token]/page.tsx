import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QueryProvider } from "@/components/query-provider";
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
      <h1 className="text-4xl leading-[1.15] font-bold tracking-[-0.01em]">{t("title")}</h1>
      <QueryProvider>
        <InvitationPanel token={token} />
      </QueryProvider>
    </div>
  );
}
