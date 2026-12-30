"use client";

import { TWO_FACTOR_REQUIRED } from "@fesvebi/shared/auth";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { TWO_FACTOR_PATH, withCallback } from "@/features/auth/callback-path";

const MAX_RETRIES = 3;

/** Sends the operator to the 2FA page, and back, when any API request answers that it needs 2FA. */
export function OperatorQueryProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [client] = useState(() => {
    const onError = (error: unknown) => {
      if (!isTwoFactorRequired(error)) return;
      router.replace(withCallback(TWO_FACTOR_PATH, location.pathname + location.search));
    };
    return new QueryClient({
      queryCache: new QueryCache({ onError }),
      mutationCache: new MutationCache({ onError }),
      defaultOptions: {
        queries: {
          retry: (failures, error) => !isTwoFactorRequired(error) && failures < MAX_RETRIES,
        },
      },
    });
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** The API client keeps the body of an error response in `info`. */
function isTwoFactorRequired(error: unknown): boolean {
  const { info } = Object(error) as { info?: { code?: unknown } | null };
  return info?.code === TWO_FACTOR_REQUIRED;
}
