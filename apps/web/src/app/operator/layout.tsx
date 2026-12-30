import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PanelFrame } from "@/components/panel-frame";
import { OperatorQueryProvider } from "@/features/auth/components/operator-query-provider";
import { PanelSignOut } from "@/features/auth/components/panel-sign-out";

export default function OperatorLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("operator");
  return (
    <PanelFrame
      title={t("title")}
      subtitle={t("subtitle")}
      items={[
        { href: "/operator/applications", label: t("applications") },
        { href: "/operator/schools", label: t("schools") },
        { href: "/operator/suggestions", label: t("suggestions") },
      ]}
      signOut={<PanelSignOut />}
    >
      <OperatorQueryProvider>{children}</OperatorQueryProvider>
    </PanelFrame>
  );
}
