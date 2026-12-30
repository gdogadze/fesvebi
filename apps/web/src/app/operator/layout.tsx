import type { ReactNode } from "react";
import { OperatorQueryProvider } from "@/features/auth/components/operator-query-provider";

export default function OperatorLayout({ children }: { children: ReactNode }) {
  return <OperatorQueryProvider>{children}</OperatorQueryProvider>;
}
