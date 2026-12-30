import type { ReactNode } from "react";
import { FieldLegend, FieldSet } from "@/components/ui/field";

/** A titled part of a long form in a panel, as on `school-round-terms`. */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <FieldSet className="min-w-0 gap-4.5 border-t-2 border-foreground pt-6">
      {/* A floating legend is laid out inside the border instead of on it. */}
      <FieldLegend className="float-left mb-0 font-bold data-[variant=legend]:text-[21px]">
        {title}
      </FieldLegend>
      {children}
    </FieldSet>
  );
}
