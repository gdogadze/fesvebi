"use client";

import { type SchoolMembersDtoOutput, schoolMembersRemove } from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { useState } from "react";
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
import { Button } from "@/components/ui/button";
import { useApiErrorText } from "@/lib/api-error";

interface MemberRemovalProps {
  member: SchoolMembersDtoOutput["members"][number];
  /** The member has no access any more. The caller takes the row away, and the dialog with it. */
  onRemoved: () => Promise<void> | void;
}

/** The button that removes a member, with the dialog that asks first. */
export function MemberRemoval({ member: { id, email, isSelf }, onRemoved }: MemberRemovalProps) {
  const t = useTranslations("schoolMembers");
  const apiErrorText = useApiErrorText();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function changeOpen(open: boolean) {
    if (isPending) return;
    setIsOpen(open);
    setFailure(null);
  }

  async function remove() {
    setIsPending(true);
    setFailure(null);
    try {
      await schoolMembersRemove(id);
    } catch (error) {
      setFailure(apiErrorText(error, t("removeFailed")));
      setIsPending(false);
      return;
    }
    await onRemoved();
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={changeOpen}>
      <AlertDialogTrigger asChild>
        <Button
          variant="link"
          size="sm"
          aria-label={t("removeOf", { email })}
          className="px-0 underline"
        >
          {t("remove")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("removeTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {isSelf ? t("leaveText") : t("removeText", { email })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div role="alert" className="empty:hidden">
          {failure && <Note variant="warning">{failure}</Note>}
        </div>
        <AlertDialogFooter>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={() => void remove()}
            className="sm:flex-1"
          >
            {t(isPending ? "removing" : "remove")}
          </Button>
          <AlertDialogCancel disabled={isPending}>{t("back")}</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
