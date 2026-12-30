"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Note } from "@/components/note";
import type { MemberSchool } from "@/features/school/load-school-context";
import { blockable } from "@/lib/blockable";

interface SchoolChoiceProps {
  schools: MemberSchool[];
  activeId?: string;
  /** Tells whether the school is active now. */
  onChoose: (id: string) => Promise<boolean>;
}

/** Lets a member of several schools choose the one to work with. */
export function SchoolChoice({ schools, activeId, onChoose }: SchoolChoiceProps) {
  const t = useTranslations("school");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [isPending, setIsPending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const isOpenedFromMenu = activeId !== undefined;

  useEffect(() => {
    if (isOpenedFromMenu) headingRef.current?.focus();
  }, [isOpenedFromMenu]);

  async function choose(id: string) {
    setIsPending(true);
    setHasFailed(false);
    setHasFailed(!(await onChoose(id)));
    setIsPending(false);
  }

  return (
    <>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-[32px] leading-tight font-bold outline-none"
      >
        {t("choose")}
      </h1>
      <ul className="flex max-w-160 flex-col gap-3">
        {schools.map(({ id, name }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={id === activeId ? "true" : undefined}
              {...blockable(isPending, () => void choose(id))}
              className="w-full rounded-2xl border px-5 py-4 text-left wrap-anywhere outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:opacity-50"
            >
              <strong className="block text-[17px]">{name}</strong>
              {id === activeId && (
                <span className="text-[15px] text-muted-foreground">{t("current")}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div aria-live="polite">
        {hasFailed && <Note variant="warning">{t("changeFailed")}</Note>}
      </div>
    </>
  );
}
