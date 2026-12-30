import { useTranslations } from "next-intl";
import { LoadFailure } from "@/components/load-failure";

interface Query {
  error: unknown;
  refetch: () => Promise<unknown>;
}

/** Stands in for the program and its rounds until both are loaded. */
export function RoundsPending({ programs, rounds }: { programs: Query; rounds: Query }) {
  const t = useTranslations("rounds");
  const error = programs.error ?? rounds.error;
  if (!error) return <p role="status">{t("loading")}</p>;
  return (
    <LoadFailure
      error={error}
      fallback={t("loadFailed")}
      retry={() => {
        if (programs.error) void programs.refetch();
        if (rounds.error) void rounds.refetch();
      }}
    />
  );
}
