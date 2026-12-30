import Link from "next/link";
import type { ReactNode } from "react";
import { withCallback } from "@/features/auth/callback-path";

interface AuthLinkProps {
  /** Another page of signing in. */
  path: string;
  /** Where to go after signing in, which the page keeps. */
  callbackPath: string;
  children: ReactNode;
}

export function AuthLink({ path, callbackPath, children }: AuthLinkProps) {
  return (
    <Link
      href={withCallback(path, callbackPath)}
      className="inline-flex min-h-11 items-center self-start rounded-md text-base text-primary underline underline-offset-4 outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {children}
    </Link>
  );
}
