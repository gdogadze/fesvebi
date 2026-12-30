import { useCallback, useRef } from "react";
import type { TurnstileHandle } from "@/components/turnstile-widget";

/** Runs a request with a Turnstile token of its own. */
export type WithTurnstileToken = <T>(request: (token: string) => Promise<T>) => Promise<T>;

/**
 * For a form that sends more than one request with the token of the same `<TurnstileWidget>`.
 * A token works once, so each request waits until the widget has a new one. The form sends one
 * request at a time.
 */
export function useTurnstile() {
  const widgetRef = useRef<TurnstileHandle>(null);
  const tokenRef = useRef<string | null>(null);
  const waitingRef = useRef<((token: string) => void) | null>(null);

  const onTokenChange = useCallback((token: string | null) => {
    const resolve = waitingRef.current;
    if (token && resolve) {
      waitingRef.current = null;
      resolve(token);
    } else {
      tokenRef.current = token;
    }
  }, []);

  const withToken: WithTurnstileToken = useCallback(async (request) => {
    const token =
      tokenRef.current ?? (await new Promise<string>((resolve) => (waitingRef.current = resolve)));
    tokenRef.current = null;
    try {
      return await request(token);
    } finally {
      widgetRef.current?.reset();
    }
  }, []);

  return { widgetRef, onTokenChange, withToken };
}
