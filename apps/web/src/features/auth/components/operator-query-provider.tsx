"use client";

import { TWO_FACTOR_REQUIRED } from "@fesvebi/shared/auth";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { TWO_FACTOR_PATH, withCallback } from "@/features/auth/callback-path";
import { apiErrorCode } from "@/lib/api-error";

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

function isTwoFactorRequired(error: unknown): boolean {
  return apiErrorCode(error) === TWO_FACTOR_REQUIRED;
}
