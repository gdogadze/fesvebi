"use client";

import { type SchoolMembersDtoOutput, schoolMembersRemove } from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { QuestionDialog } from "@/components/question-dialog";
import { Button } from "@/components/ui/button";

interface MemberRemovalProps {
  member: SchoolMembersDtoOutput["members"][number];
  /** The member has no access any more. The caller takes the row away, and the dialog with it. */
  onRemoved: () => Promise<void> | void;
}

/** The button that removes a member, with the dialog that asks first. */
export function MemberRemoval({ member: { id, email, isSelf }, onRemoved }: MemberRemovalProps) {
  const t = useTranslations("schoolMembers");

  async function remove() {
    await schoolMembersRemove(id);
    await onRemoved();
  }

  return (
    <QuestionDialog
      trigger={
        <Button
          variant="link"
          size="sm"
          aria-label={t("removeOf", { email })}
          className="px-0 underline"
        >
          {t("remove")}
        </Button>
      }
      title={t("removeTitle")}
      text={isSelf ? t("leaveText") : t("removeText", { email })}
      action={{ label: t("remove"), pending: t("removing"), variant: "destructive" }}
      failed={t("removeFailed")}
      onConfirm={remove}
    />
  );
}
