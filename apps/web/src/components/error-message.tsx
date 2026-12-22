"use client";

import * as Sentry from "@sentry/nextjs";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

interface ErrorMessageProps {
  error: Error;
  retry: () => void;
}

/** Reports a rendering error and offers to try again. */
export function ErrorMessage({ error, retry }: ErrorMessageProps) {
  const t = useTranslations("error");

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div role="alert" className="space-y-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("description")}</p>
      <Button size="lg" onClick={retry}>
        {t("retry")}
      </Button>
    </div>
  );
}
