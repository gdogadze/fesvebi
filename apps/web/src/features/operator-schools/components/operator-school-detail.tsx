"use client";

import {
  getOperatorSchoolsDetailQueryKey,
  getOperatorSchoolsListQueryKey,
  type OperatorSchoolDetailDtoOutput,
  useOperatorSchoolsDetail,
} from "@fesvebi/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { DetailRow, ItemDetail } from "@/components/item-detail";
import { LoadFailure } from "@/components/load-failure";
import { DetailSection } from "@/features/operator-schools/components/detail-section";
import { OperatorRecipients } from "@/features/operator-schools/components/operator-recipients";
import { OperatorSchoolForm } from "@/features/operator-schools/components/operator-school-form";
import { OperatorSchoolPeople } from "@/features/operator-schools/components/operator-school-people";
import { SchoolStatusChange } from "@/features/operator-schools/components/school-status-change";
import { useApiErrorText } from "@/lib/api-error";
import { useFormatDay } from "@/lib/format-day";

export function OperatorSchoolDetail({ id }: { id: string }) {
  const t = useTranslations("operatorSchools");
  const apiErrorText = useApiErrorText();
  const { data, error, refetch } = useOperatorSchoolsDetail(id);

  if (data) return <School school={data} reload={refetch} />;
  if (error) {
    return (
      <LoadFailure message={apiErrorText(error, t("loadFailed"))} retry={() => void refetch()} />
    );
  }
  return <p role="status">{t("loading")}</p>;
}

interface SchoolProps {
  school: OperatorSchoolDetailDtoOutput;
  reload: () => Promise<{ isError: boolean }>;
}

function School({ school, reload }: SchoolProps) {
  const { id, status, name, slug, createdAt, recipients } = school;
  const t = useTranslations("operatorSchools");
  const formatDay = useFormatDay();
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The operator has just chosen this school, and on a phone it is below the list. A change of the
  // status takes its dialog away together with the focused button.
  useEffect(() => headingRef.current?.focus(), [status]);

  function showChanged(changed: OperatorSchoolDetailDtoOutput) {
    queryClient.setQueryData(getOperatorSchoolsDetailQueryKey(id), changed);
    // The school may have another name now, belong to the other list or have nothing to verify.
    void queryClient.invalidateQueries({ queryKey: getOperatorSchoolsListQueryKey() });
  }

  return (
    <ItemDetail title={name} titleRef={headingRef}>
      <dl>
        <DetailRow name={t("status")}>
          <span aria-live="polite">{t(`statuses.${status}`)}</span>
        </DetailRow>
        <DetailRow name={t("slug")}>{slug}</DetailRow>
        <DetailRow name={t("addedOn")}>{formatDay(createdAt)}</DetailRow>
      </dl>
      <DetailSection id="verified-title" title={t("verified")}>
        <OperatorSchoolForm school={school} onSaved={showChanged} />
      </DetailSection>
      <DetailSection id="recipients-title" title={t("recipients")}>
        <OperatorRecipients
          recipients={recipients}
          onVerified={(verified) =>
            showChanged({
              ...school,
              recipients: recipients.map((other) => (other.id === verified.id ? verified : other)),
            })
          }
          reload={reload}
        />
      </DetailSection>
      <OperatorSchoolPeople school={school} onChanged={reload} />
      <SchoolStatusChange key={status} school={school} onChanged={showChanged} />
    </ItemDetail>
  );
}
