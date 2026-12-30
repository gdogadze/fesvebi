import { type RoundCondition, roundConditionSchema } from "@fesvebi/shared/rounds/transitions";
import { useTranslations } from "next-intl";
import { useApiErrorText } from "@/lib/api-error";

/** What the round lacks for the refused transition, each thing once. */
function unmetConditions(error: unknown): RoundCondition[] {
  const { info } = Object(error) as { info?: { errors?: unknown } | null };
  const errors: unknown[] = Array.isArray(info?.errors) ? info.errors : [];
  const conditions = errors.flatMap((item) => {
    const { data } = roundConditionSchema.safeParse((Object(item) as { code?: unknown }).code);
    return data ? [data] : [];
  });
  return [...new Set(conditions)];
}

/** Explains in Georgian why the status of a round did not change. */
export function useTransitionErrorText() {
  const t = useTranslations("rounds.conditions");
  const apiErrorText = useApiErrorText();
  return (error: unknown, fallback: string): string => {
    const conditions = unmetConditions(error);
    if (conditions.length === 0) return apiErrorText(error, fallback);
    return conditions.map((condition) => t(condition)).join(" ");
  };
}
