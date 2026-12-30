import type { ReactNode } from "react";
import { PageTitle } from "@/components/page-title";

interface TextPageProps {
  title: string;
  /** What stands above the first section. */
  children: ReactNode;
  sections: { title: string; text: string }[];
}

/** A page that is only text, with the type and margins of the `round` screen. */
export function TextPage({ title, children, sections }: TextPageProps) {
  return (
    <div className="flex max-w-160 flex-col gap-8 text-[17px] leading-normal">
      <div className="flex flex-col gap-4">
        <PageTitle>{title}</PageTitle>
        {children}
      </div>
      {sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-4">
          <h2 className="text-[26px] leading-tight font-bold">{section.title}</h2>
          <p>{section.text}</p>
        </section>
      ))}
    </div>
  );
}
