"use client";

import { SignedIn } from "@/features/auth/components/signed-in";
import { LoginForm, type LoginFormProps } from "@/features/auth/components/login-form";
import { authClient } from "@/lib/auth-client";

/** The form shows at once, also while the API wakes up; it gives way if there is a session. */
export function LoginPanel(props: LoginFormProps) {
  const { data: session } = authClient.useSession();
  return session ? <SignedIn email={session.user.email} /> : <LoginForm {...props} />;
}
