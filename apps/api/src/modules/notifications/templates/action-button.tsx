import type { PropsWithChildren } from "react";
import { Button } from "react-email";
import { palette } from "./palette";

/** The one thing to do in an email. */
export function ActionButton({ href, children }: PropsWithChildren<{ href: string }>) {
  return (
    <Button
      href={href}
      style={{
        padding: "14px 24px",
        borderRadius: 28,
        backgroundColor: palette.beet,
        color: palette.white,
        fontSize: 18,
        fontWeight: 600,
      }}
    >
      {children}
    </Button>
  );
}
