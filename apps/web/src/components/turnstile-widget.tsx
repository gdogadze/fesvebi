"use client";

import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import Script from "next/script";
import { type Ref, useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from "react";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Cloudflare's full-width widget needs 300 px; a 320 px phone leaves less than that. */
const MIN_FLEXIBLE_WIDTH = 300;

export interface TurnstileHandle {
  /** Asks for a new token. */
  reset: () => void;
}

interface TurnstileWidgetProps {
  /** Receives a token to send in the `X-Turnstile-Token` header, or `null` while there is none. */
  onTokenChange: (token: string | null) => void;
  /** A token works only once: call `reset()` after every request that carried one, also a failed one. */
  ref?: Ref<TurnstileHandle>;
}

/** The Cloudflare Turnstile check of a public form. It goes above the submit button. */
export function TurnstileWidget({ onTokenChange, ref }: TurnstileWidgetProps) {
  const t = useTranslations("turnstile");
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [isScriptLoaded, setIsScriptLoaded] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const receiveToken = useEffectEvent((token: string | null) => onTokenChange(token));

  useImperativeHandle(ref, () => ({
    reset() {
      if (!widgetIdRef.current) return;
      onTokenChange(null);
      turnstile.reset(widgetIdRef.current);
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!isScriptLoaded || !container) return;

    const fail = () => {
      receiveToken(null);
      setHasFailed(true);
    };
    // By default Turnstile itself retries after an error and replaces an expired token.
    const widgetId = turnstile.render(container, {
      sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY as string, // next.config.ts requires it.
      theme: "light",
      size: container.clientWidth < MIN_FLEXIBLE_WIDTH ? "compact" : "flexible",
      callback: (token) => {
        receiveToken(token);
        setHasFailed(false);
      },
      "expired-callback": () => receiveToken(null),
      "error-callback": fail,
      "unsupported-callback": fail,
    });
    if (!widgetId) return;
    widgetIdRef.current = widgetId;
    return () => {
      widgetIdRef.current = null;
      turnstile.remove(widgetId);
    };
  }, [isScriptLoaded]);

  // next/script also calls onLoad for a script that failed on an earlier page.
  const checkScript = () => {
    if (typeof turnstile === "undefined") setHasFailed(true);
    else setIsScriptLoaded(true);
  };

  return (
    <div role="group" aria-label={t("label")}>
      {/* onLoad runs while the script loads, onReady when an earlier page has loaded it. */}
      <Script
        src={SCRIPT_URL}
        onLoad={checkScript}
        onReady={checkScript}
        onError={() => setHasFailed(true)}
      />
      {isScriptLoaded ? (
        // Zero line height: Cloudflare's iframe is inline and would leave a gap below itself.
        <div ref={containerRef} className="min-h-[65px] leading-[0]" />
      ) : (
        <div className="flex min-h-[65px] items-center justify-center rounded-lg border-[1.5px] border-dashed border-input text-[15px] text-muted-foreground">
          {t("label")}
        </div>
      )}
      <div aria-live="polite">
        {hasFailed && (
          <p className="mt-1.5 flex items-start gap-1.5 text-[15px] font-semibold text-destructive">
            <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
            {t("error")}
          </p>
        )}
      </div>
    </div>
  );
}
