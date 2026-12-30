import type { ReactNode } from "react";

export type Term = [name: string, value: ReactNode];

/** The rows of `round`: the name above the value and, from 1280 px, next to it. */
export function TermList({ terms }: { terms: Term[] }) {
  return (
    <dl>
      {terms.map(([name, value]) => (
        <div
          key={name}
          className="border-t py-3.5 xl:grid xl:grid-cols-[230px_minmax(0,1fr)] xl:gap-6 xl:py-4"
        >
          <dt className="text-[15px] text-muted-foreground xl:text-[17px]">{name}</dt>
          <dd className="mt-0.5 whitespace-pre-line xl:mt-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
