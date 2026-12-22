"use client";

import { NextIntlClientProvider } from "next-intl";
import { ErrorMessage } from "@/components/error-message";
import messages from "../../messages/ka.json";
import "./globals.css";

/** Shown when the root layout itself fails, so it has to bring its own document and texts. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="ka">
      <body className="p-6 font-sans antialiased">
        <NextIntlClientProvider locale="ka" messages={{ error: messages.error }}>
          <ErrorMessage error={error} retry={reset} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
