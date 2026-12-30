"use client";

import { ErrorMessage } from "@/components/error-message";
import { SiteFrame } from "@/components/site-frame";

export default function ErrorPage({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <SiteFrame>
      <ErrorMessage error={error} retry={retry} />
    </SiteFrame>
  );
}
