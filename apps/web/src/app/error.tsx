"use client";

import { ErrorMessage } from "@/components/error-message";
import { SiteFrame } from "@/components/site-frame";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <SiteFrame>
      <ErrorMessage error={error} retry={reset} />
    </SiteFrame>
  );
}
