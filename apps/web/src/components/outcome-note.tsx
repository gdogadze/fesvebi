import { useEffect, useRef } from "react";
import { Note } from "@/components/note";

/** What came of an action, or what changed without one. */
export interface Outcome {
  text: string;
  hasFailed?: boolean;
  /** Nobody on this page asked for it, so it does not interrupt what the user is doing. */
  isUnasked?: boolean;
}

/**
 * Shows the outcome of an action on a row. The row with the focused button may be gone, so the
 * focus moves here. An unasked outcome takes the focus only if it has been lost.
 */
export function OutcomeNote({ outcome }: { outcome: Outcome | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!outcome) return;
    const isFocusLost = document.activeElement === document.body;
    if (!outcome.isUnasked || isFocusLost) ref.current?.focus();
  }, [outcome]);
  return (
    // `sr-only` and not `hidden`: a hidden region would not announce what appears in it.
    <div ref={ref} tabIndex={-1} aria-live="polite" className="outline-none empty:sr-only">
      {outcome && <Note variant={outcome.hasFailed ? "warning" : "info"}>{outcome.text}</Note>}
    </div>
  );
}
