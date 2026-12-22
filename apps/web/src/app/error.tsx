"use client";

import { ErrorMessage } from "@/components/error-message";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorMessage error={error} retry={reset} />;
}
