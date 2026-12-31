"use client";

import { useTranslations } from "next-intl";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Note } from "@/components/note";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ActionButton } from "@/components/action-button";
import { isRefusal, useApiErrorText } from "@/lib/api-error";

interface QuestionDialogProps {
  /** The button that opens the dialog. */
  trigger: ReactNode;
  title: string;
  text: ReactNode;
  /** What has to be filled in before the action. */
  children?: ReactNode;
  action: {
    label: string;
    pending: string;
    variant?: ComponentProps<typeof ActionButton>["variant"];
  };
  /** Explains a failure that has no text of its own. */
  failed: string;
  /** Takes the place of `failed` when no refusal came back: the action may have been done. */
  unanswered?: string;
  onOpen?: () => void;
  /** Checks what was filled in, and shows what is wrong. The action waits until it is right. */
  isReady?: () => boolean | Promise<boolean>;
  /** Does what was asked about. After it the caller takes the dialog away. */
  onConfirm: () => Promise<void>;
}

/** Asks before an action, and says in the dialog why it was refused. */
export function QuestionDialog({
  trigger,
  title,
  text,
  children,
  action,
  failed,
  unanswered = failed,
  onOpen,
  isReady,
  onConfirm,
}: QuestionDialogProps) {
  const t = useTranslations("panel");
  const apiErrorText = useApiErrorText();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function changeOpen(open: boolean) {
    if (isPending) return;
    setIsOpen(open);
    setFailure(null);
    if (open) onOpen?.();
  }

  async function confirm() {
    const ready = isReady?.() ?? true;
    if (ready === false) return;
    setIsPending(true);
    setFailure(null);
    if (!(await ready)) {
      setIsPending(false);
      return;
    }
    try {
      await onConfirm();
    } catch (error) {
      setFailure(apiErrorText(error, isRefusal(error) ? failed : unanswered));
      setIsPending(false);
    }
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={changeOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <div role="alert" className="empty:hidden">
          {failure && <Note variant="warning">{failure}</Note>}
        </div>
        <AlertDialogFooter>
          <ActionButton
            variant={action.variant}
            isBlocked={isPending}
            onClick={() => void confirm()}
            className="sm:flex-1"
          >
            {isPending ? action.pending : action.label}
          </ActionButton>
          <AlertDialogCancel disabled={isPending}>{t("back")}</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
