"use client";

import { useTranslations } from "next-intl";
import type { Ref } from "react";

interface MenuButtonProps {
  ref?: Ref<HTMLButtonElement>;
  isOpen: boolean;
  /** The ID of the menu. */
  controls: string;
  onClick: () => void;
}

/** Opens the menu of the site or of a panel on a phone. The desktop shows the menu itself. */
export function MenuButton({ ref, isOpen, controls, onClick }: MenuButtonProps) {
  const t = useTranslations("layout");
  return (
    <button
      ref={ref}
      type="button"
      aria-label={t("menu")}
      aria-expanded={isOpen}
      aria-controls={controls}
      onClick={onClick}
      className="flex size-12 items-center justify-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        className="size-6"
      >
        <path d="M4 8h16M4 16h16" />
      </svg>
    </button>
  );
}
