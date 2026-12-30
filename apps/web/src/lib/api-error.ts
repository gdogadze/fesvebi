import { useTranslations } from "next-intl";
import type messages from "../../messages/ka.json";

/** The stable code of an error response. The API client keeps its body in `info`. */
export function apiErrorCode(error: unknown): string | undefined {
  const { info } = Object(error) as { info?: { code?: unknown } | null };
  return typeof info?.code === "string" ? info.code : undefined;
}

/** Explains a failed API request in Georgian, or gives `fallback` when its code has no text. */
export function useApiErrorText() {
  const t = useTranslations("errors");
  return (error: unknown, fallback: string): string => {
    const code = apiErrorCode(error) as keyof typeof messages.errors | undefined;
    return code && t.has(code) ? t(code) : fallback;
  };
}
