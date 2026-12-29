import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface NoteProps {
  variant?: "info" | "warning";
  children: ReactNode;
}

export function Note({ variant = "info", children }: NoteProps) {
  const isWarning = variant === "warning";
  return (
    <div
      className={cn(
        "flex gap-2.5 rounded-lg px-4 py-3.5 text-base wrap-anywhere",
        isWarning ? "bg-warning-muted" : "bg-muted",
      )}
    >
      {isWarning && (
        <TriangleAlert aria-hidden="true" className="size-5.5 shrink-0 text-destructive" />
      )}
      <div>{children}</div>
    </div>
  );
}
