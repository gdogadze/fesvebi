import { type LucideIcon, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface NoteProps {
  variant?: "info" | "warning";
  /** Decorative. A warning has its own. */
  icon?: LucideIcon;
  children: ReactNode;
}

export function Note({ variant = "info", icon, children }: NoteProps) {
  const isWarning = variant === "warning";
  const Icon = isWarning ? TriangleAlert : icon;
  return (
    <div
      className={cn(
        "flex gap-2.5 rounded-lg px-4 py-3.5 text-base wrap-anywhere",
        isWarning ? "bg-warning-muted" : "bg-muted",
      )}
    >
      {Icon && (
        <Icon
          aria-hidden="true"
          className={cn("size-5.5 shrink-0", isWarning && "text-destructive")}
        />
      )}
      <div>{children}</div>
    </div>
  );
}
