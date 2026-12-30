"use client";

import { TWO_FACTOR_REQUIRED } from "@fesvebi/shared/auth";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { LOGIN_PATH, TWO_FACTOR_PATH, withCallback } from "@/features/auth/callback-path";
import { apiErrorCode, isRefusal } from "@/lib/api-error";

const MAX_RETRIES = 3;

/** What the user has to do before the API answers. */
const SIGN_IN_STEPS = new Map<string | undefined, string>([
  ["UNAUTHORIZED", LOGIN_PATH],
  [TWO_FACTOR_REQUIRED, TWO_FACTOR_PATH],
]);

/**
 * For a page that calls the API from the browser. When any request answers that the session has
 * ended or needs 2FA, it sends the user to that page, and back.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [client] = useState(() => {
    const onError = (error: unknown) => {
      const step = SIGN_IN_STEPS.get(apiErrorCode(error));
      if (step) router.replace(withCallback(step, location.pathname + location.search));
    };
    return new QueryClient({
      queryCache: new QueryCache({ onError }),
      mutationCache: new MutationCache({ onError }),
      defaultOptions: {
        queries: { retry: (failures, error) => !isRefusal(error) && failures < MAX_RETRIES },
      },
    });
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
