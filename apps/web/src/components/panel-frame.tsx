"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { MenuButton } from "@/components/menu-button";
import { SiteLink } from "@/components/site-link";
import { SkipLink } from "@/components/skip-link";
import { isWithin } from "@/lib/is-within";
import { cn } from "@/lib/utils";

interface PanelFrameProps {
  /** Who works here, and with which schools. */
  title: string;
  subtitle?: string;
  /** Changes who or where: a button under the subtitle. */
  action?: { label: string; onClick: () => void };
  /** `isOpen`: the open page belongs to the item, although it is not at its address. */
  items: { href: string; label: string; isOpen?: boolean }[];
  /** An item was chosen, also the one of the page that is already open. */
  onNavigate?: () => void;
  signOut: ReactNode;
  children: ReactNode;
}

/** The sidebar and the content of a panel. On a phone a button opens the sidebar as a menu. */
export function PanelFrame({
  title,
  subtitle,
  action,
  items,
  onNavigate,
  signOut,
  children,
}: PanelFrameProps) {
  const t = useTranslations("panel");
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  // One page can be below another. Then only the item that is closer to the open page is active.
  const [closestItem] = items
    .filter(({ href }) => isWithin(pathname, href))
    .sort((a, b) => b.href.length - a.href.length);
  const activeItem = items.find((item) => item.isOpen) ?? closestItem;
  return (
    <div className="flex flex-1 flex-col text-base lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <header className="lg:bg-sidebar">
        <SkipLink />
        <div className="flex flex-col lg:sticky lg:top-0 lg:h-dvh lg:gap-1.5 lg:overflow-y-auto lg:py-5.5">
          <div className="flex items-center justify-between py-3 pr-3 pl-6 lg:p-0 lg:pl-5.5">
            <SiteLink />
            <MenuButton isOpen={isOpen} controls="panel-menu" onClick={() => setIsOpen(!isOpen)} />
          </div>
          <div
            id="panel-menu"
            className={cn(
              "flex flex-1 flex-col gap-5.5 bg-sidebar py-5.5 lg:py-0",
              !isOpen && "max-lg:hidden",
            )}
          >
            <div className="px-6 lg:px-5.5">
              <p className="font-semibold wrap-anywhere">{title}</p>
              {subtitle && <p className="text-[15px] text-muted-foreground">{subtitle}</p>}
              {action && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    action.onClick();
                  }}
                  className="min-h-11 rounded-md font-semibold text-primary underline outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {action.label}
                </button>
              )}
            </div>
            {items.length > 0 && (
              <nav aria-label={t("nav")} className="flex flex-col gap-0.5 pr-4">
                {items.map(({ href, label }) => {
                  const isActive = href === activeItem?.href;
                  return (
                    <Link
                      key={href}
                      href={href}
                      // The link of an item can lead to another page than the open one.
                      aria-current={
                        isActive ? (isWithin(pathname, href) ? "page" : true) : undefined
                      }
                      onClick={() => {
                        setIsOpen(false);
                        onNavigate?.();
                      }}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-r-[10px] pr-3.5 font-medium outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50",
                        isActive && "font-bold text-primary",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn("h-7 w-2.5 rounded-r-[5px]", isActive && "bg-primary")}
                      />
                      {label}
                    </Link>
                  );
                })}
              </nav>
            )}
            <div className="px-6 lg:mt-auto lg:px-5.5">{signOut}</div>
          </div>
        </div>
      </header>
      <main
        id="content"
        tabIndex={-1}
        className="flex flex-col gap-7 px-6 pt-4 pb-10 outline-none lg:px-10 lg:pt-7.5 lg:pb-12"
      >
        {children}
      </main>
    </div>
  );
}
