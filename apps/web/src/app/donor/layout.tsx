import type { ReactNode } from "react";
import { SiteFrame } from "@/components/site-frame";
import { QueryProvider } from "@/features/auth/components/query-provider";

export default function DonorLayout({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <SiteFrame>{children}</SiteFrame>
    </QueryProvider>
  );
}
