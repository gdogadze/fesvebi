import { useTranslations } from "next-intl";
import type messages from "../../messages/ka.json";

/** The stable code of an error response. The API client keeps its body in `info`. */
export function apiErrorCode(error: unknown): string | undefined {
  const { info } = Object(error) as { info?: { code?: unknown } | null };
  return typeof info?.code === "string" ? info.code : undefined;
}

function statusOf(error: unknown): number | undefined {
  const { status } = Object(error) as { status?: unknown };
  return typeof status === "number" ? status : undefined;
}

/** The server understood the request and refused it, so repeating it at once is pointless. */
export function isRefusal(error: unknown): boolean {
  const status = statusOf(error) ?? 0;
  return status >= 400 && status < 500;
}

/** A refusal that also a later try would not change. A timeout and too many requests pass. */
export function isFinal(error: unknown): boolean {
  return isRefusal(error) && ![408, 429].includes(statusOf(error) ?? 0);
}

/** Explains a failed API request in Georgian, or gives `fallback` when its code has no text. */
export function useApiErrorText() {
  const t = useTranslations("errors");
  return (error: unknown, fallback: string): string => {
    const code = apiErrorCode(error) as keyof typeof messages.errors | undefined;
    return code && t.has(code) ? t(code) : fallback;
  };
}
