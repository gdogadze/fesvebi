import { TURNSTILE_FAILED } from "@fesvebi/shared/turnstile";
import { useCallback, useRef } from "react";
import type { TurnstileHandle } from "@/components/turnstile-widget";

/** Runs a request with a Turnstile token of its own. Rejects when there is none. */
export type WithTurnstileToken = <T>(request: (token: string) => Promise<T>) => Promise<T>;

/** Long enough to solve a challenge. A script that a browser holds back never reports an error. */
const MAX_WAIT_MS = 30_000;

interface Waiting {
  resolve: (token: string) => void;
  reject: (error: Error) => void;
}

/** Looks like the refusal of the API, so the forms explain both with the same text. */
const missingToken = () =>
  Object.assign(new Error("Turnstile gave no token"), { info: { code: TURNSTILE_FAILED } });

/**
 * For a form that sends more than one request with the token of the same `<TurnstileWidget>`.
 * A token works once, so each request waits until the widget has a new one, but not for ever. The
 * form sends one request at a time.
 */
export function useTurnstile() {
  const widgetRef = useRef<TurnstileHandle>(null);
  const tokenRef = useRef<string | null>(null);
  const waitingRef = useRef<Waiting | null>(null);
  const hasFailedRef = useRef(false);

  const onTokenChange = useCallback((token: string | null) => {
    if (token) hasFailedRef.current = false;
    if (token && waitingRef.current) waitingRef.current.resolve(token);
    else tokenRef.current = token;
  }, []);

  const onFailure = useCallback(() => {
    hasFailedRef.current = true;
    waitingRef.current?.reject(missingToken());
  }, []);

  const withToken: WithTurnstileToken = useCallback(
    async (request) => {
      const nextToken = () => {
        const timer = setTimeout(onFailure, MAX_WAIT_MS);
        return new Promise<string>((resolve, reject) => {
          waitingRef.current = { resolve, reject };
        }).finally(() => {
          clearTimeout(timer);
          waitingRef.current = null;
        });
      };

      if (!tokenRef.current && hasFailedRef.current) throw missingToken();
      const token = tokenRef.current ?? (await nextToken());
      tokenRef.current = null;
      try {
        return await request(token);
      } finally {
        widgetRef.current?.reset();
      }
    },
    [onFailure],
  );

  return { widgetRef, onTokenChange, onFailure, withToken };
}
