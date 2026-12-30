import type { ReactNode } from "react";

interface PageTitleProps {
  /** For a title that replaces a form: the focused button is gone with it. */
  takesFocus?: boolean;
  children: ReactNode;
}

/** The title of a public page. */
export function PageTitle({ takesFocus = false, children }: PageTitleProps) {
  return (
    <h1
      ref={takesFocus ? focusOnMount : undefined}
      tabIndex={takesFocus ? -1 : undefined}
      className="text-4xl leading-[1.15] font-bold tracking-[-0.01em] outline-none"
    >
      {children}
    </h1>
  );
}

function focusOnMount(heading: HTMLElement | null) {
  heading?.focus();
}
