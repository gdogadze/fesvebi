import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { FieldError } from "@/components/ui/field";

/** The error of one field. The field refers to it by `id` in its `aria-describedby`. */
export function FieldErrorText({ id, children }: { id: string; children: ReactNode }) {
  return (
    <FieldError id={id}>
      <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
      {children}
    </FieldError>
  );
}
