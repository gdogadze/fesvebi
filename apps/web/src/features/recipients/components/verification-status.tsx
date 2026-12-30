import { Check, Clock } from "lucide-react";
import { useTranslations } from "next-intl";

/** Green only when the operator has verified the bank details. */
export function VerificationStatus({ isVerified }: { isVerified: boolean }) {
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
