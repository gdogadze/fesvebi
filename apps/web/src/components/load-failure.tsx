import { useTranslations } from "next-intl";
import type { MouseEvent } from "react";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { isFinal, useApiErrorText } from "@/lib/api-error";

interface LoadFailureProps {
  error: unknown;
  /** Explains an error that has no text of its own. */
  fallback: string;
  retry: () => void;
}

/** Stands in for data that could not be loaded. Offers to try again when that can help. */
export function LoadFailure({ error, fallback, retry }: LoadFailureProps) {
  const t = useTranslations("panel");
  const apiErrorText = useApiErrorText();

  /** The button goes away while the data loads, so the focus moves to the area that shows it. */
  function retryFromArea({ currentTarget }: MouseEvent<HTMLButtonElement>) {
    const area = currentTarget.closest<HTMLElement>("[tabindex='-1']");
    area?.focus({ preventScroll: true });
    retry();
  }

  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <Note variant="warning">{apiErrorText(error, fallback)}</Note>
      {!isFinal(error) && (
        <Button variant="outline" size="sm" onClick={retryFromArea}>
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
