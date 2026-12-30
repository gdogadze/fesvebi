import type { ReactNode } from "react";

interface DetailSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

/** A titled part of the detail of a school. */
export function DetailSection({ id, title, children }: DetailSectionProps) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 pt-3">
      <h3 id={id} className="text-[21px] font-bold">
        {title}
      </h3>
      {children}
    </section>
  );
}
