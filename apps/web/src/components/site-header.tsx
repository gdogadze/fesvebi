"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useRef, useState } from "react";
import { MenuButton } from "@/components/menu-button";
import { SiteLink } from "@/components/site-link";
import { SkipLink } from "@/components/skip-link";
import { Button } from "@/components/ui/button";
import { isWithin } from "@/lib/is-within";
import { cn } from "@/lib/utils";

/** Marks the link of the open page, and `/schools` also on the page of a school or a round. */
function currentOf(pathname: string, href: string) {
  if (pathname === href) return "page";
  // The application form is not one of the schools.
  if (pathname === "/schools/apply") return undefined;
  if (href === "/schools" && isWithin(pathname, "/rounds")) return true;
  return isWithin(pathname, href) || undefined;
}

/** The logo and the links of the site. On a phone a button opens the links under the logo. */
export function SiteHeader() {
  const t = useTranslations();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const close = () => setIsOpen(false);
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !isOpen) return;
    close();
    // The focused link disappears with the menu.
    menuButton.current?.focus();
  };
  const pages = [
    { href: "/schools", label: t("schools.title") },
    { href: "/suggest-school", label: t("schoolSuggestion.title") },
    { href: "/about", label: t("about.title") },
  ];
  return (
    <header onKeyDown={closeOnEscape}>
      <SkipLink />
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between py-3 lg:px-20 lg:py-5">
        <SiteLink className="ml-6 lg:ml-0 lg:text-3xl" />
        <div className="mr-3 lg:hidden">
          <MenuButton
            ref={menuButton}
            isOpen={isOpen}
            controls="site-menu"
            onClick={() => setIsOpen(!isOpen)}
          />
        </div>
        <nav
          id="site-menu"
          aria-label={t("layout.nav")}
          className={cn(
            "flex max-lg:mt-3 max-lg:-mb-3 max-lg:w-full max-lg:flex-col max-lg:gap-1 max-lg:bg-muted max-lg:px-6 max-lg:py-4 lg:items-center lg:gap-9",
            !isOpen && "max-lg:hidden",
          )}
        >
          {pages.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={currentOf(pathname, href)}
              onClick={close}
              className="flex min-h-12 items-center self-start rounded-md text-[17px] font-semibold decoration-primary decoration-3 underline-offset-8 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current]:underline"
            >
              {label}
            </Link>
          ))}
          <Button asChild variant="outline" className="max-lg:mt-2 max-lg:self-start">
            <Link href="/login" onClick={close}>
              {t("login.title")}
            </Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
