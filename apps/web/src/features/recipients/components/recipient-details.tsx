import type { RecipientDetailDtoOutput } from "@fesvebi/api-client";
import { formatIban } from "@fesvebi/shared/iban";
import { useTranslations } from "next-intl";
import { DetailRow } from "@/components/item-detail";
import { VerificationStatus } from "@/features/recipients/components/verification-status";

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
