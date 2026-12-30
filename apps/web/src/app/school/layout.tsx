import type { ReactNode } from "react";
import { QueryProvider } from "@/features/auth/components/query-provider";
import { SchoolFrame } from "@/features/school/components/school-frame";

export default function SchoolLayout({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <SchoolFrame>{children}</SchoolFrame>
    </QueryProvider>
  );
}
