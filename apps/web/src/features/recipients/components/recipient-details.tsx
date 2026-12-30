import type { RecipientDetailDtoOutput } from "@fesvebi/api-client";
import { formatIban } from "@fesvebi/shared/iban";
import { Check, Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { DetailRow } from "@/components/item-detail";

/** Bank details in full, except the name of the organization, which is the title above them. */
export function RecipientDetails({ recipient }: { recipient: RecipientDetailDtoOutput }) {
  const t = useTranslations("recipients");
  return (
    <div className="flex flex-col gap-3">
      <VerificationStatus isVerified={recipient.verifiedAt !== null} />
      <dl>
        <DetailRow name={t("type")}>{t(`types.${recipient.type}`)}</DetailRow>
        <DetailRow name={t("identificationCode")}>{recipient.identificationCode}</DetailRow>
        <DetailRow name={t("accountHolder")}>{recipient.accountHolder}</DetailRow>
        <DetailRow name={t("iban")}>
          <span className="font-semibold tabular-nums">{formatIban(recipient.iban)}</span>
        </DetailRow>
        <DetailRow name={t("bankName")}>{recipient.bankName}</DetailRow>
        {recipient.treasuryCode && (
          <DetailRow name={t("treasuryCode")}>{recipient.treasuryCode}</DetailRow>
        )}
        <DetailRow name={t("paymentPurposeTemplate")}>{recipient.paymentPurposeTemplate}</DetailRow>
      </dl>
    </div>
  );
}

/** Green only when the operator has verified the details. */
function VerificationStatus({ isVerified }: { isVerified: boolean }) {
  const t = useTranslations("recipients");
  if (isVerified) {
    return (
      <p className="flex items-center gap-1.5 font-semibold text-confirmed">
        <Check aria-hidden="true" className="size-5 shrink-0" />
        {t("verified")}
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1.5 font-semibold">
      <Clock aria-hidden="true" className="size-5 shrink-0" />
      {t("unverified")}
    </p>
  );
}
