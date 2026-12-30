"use client";

import {
  type OperatorSchoolDetailDtoOutput,
  useOperatorSchoolsReactivate,
  useOperatorSchoolsSuspend,
} from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { QuestionDialog } from "@/components/question-dialog";
import { Button } from "@/components/ui/button";
import { DetailSection } from "@/features/operator-schools/components/detail-section";

interface SchoolStatusChangeProps {
  school: OperatorSchoolDetailDtoOutput;
  /** The caller shows the changed school with a new instance, which has no open dialog. */
  onChanged: (school: OperatorSchoolDetailDtoOutput) => void;
}

/** Suspends an active school and reactivates a suspended one, and asks first. */
export function SchoolStatusChange({
  school: { id, name, status },
  onChanged,
}: SchoolStatusChangeProps) {
  const t = useTranslations("operatorSchools");
  const suspension = useOperatorSchoolsSuspend();
  const reactivation = useOperatorSchoolsReactivate();
  const isActive = status === "ACTIVE";
  const change = isActive ? "suspension" : "reactivation";

  async function confirm() {
    onChanged(await (isActive ? suspension : reactivation).mutateAsync({ id }));
  }

  return (
    <DetailSection id="status-title" title={t(`${change}.title`)}>
      <div>
        <QuestionDialog
          trigger={
            <Button variant={isActive ? "destructive" : "outline"}>{t(`${change}.action`)}</Button>
          }
          title={t(`${change}.title`)}
          text={t(`${change}.text`, { name })}
          action={{
            label: t(`${change}.action`),
            pending: t(`${change}.pending`),
            variant: isActive ? "destructive" : "default",
          }}
          failed={t(`${change}.failed`)}
          onConfirm={confirm}
        />
      </div>
    </DetailSection>
  );
}
