import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function useSignOut(onSignedOut: () => void) {
  const [isPending, setIsPending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function signOut() {
    setIsPending(true);
    setHasFailed(false);
    const isSignedOut = await authClient.signOut().then(
      ({ error }) => !error,
      () => false,
    );
    // It stays pending: something else takes the place of the button.
    if (isSignedOut) return onSignedOut();
    setHasFailed(true);
    setIsPending(false);
  }

  return { signOut: () => void signOut(), isPending, hasFailed };
}
