import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

/** The header and footer of every page that is not in a panel. */
export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main
        id="content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 px-6 pt-5 pb-16 outline-none lg:px-20 lg:pt-8"
      >
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
