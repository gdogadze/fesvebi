import type { ReactNode, Ref } from "react";

interface ItemDetailProps {
  title: string;
  titleRef: Ref<HTMLHeadingElement>;
  children: ReactNode;
}

/** The right side of a list with a detail in a panel. The title can take the focus. */
export function ItemDetail({ title, titleRef, children }: ItemDetailProps) {
  return (
    <article className="@container flex flex-col gap-5 rounded-2xl border bg-card p-5 wrap-anywhere sm:p-7">
      <h2 ref={titleRef} tabIndex={-1} className="text-2xl leading-tight font-bold outline-none">
        {title}
      </h2>
      {children}
    </article>
  );
}

/** A row of the `<dl>` in the detail. */
export function DetailRow({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-5 border-t py-3.25 @lg:grid-cols-[210px_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
