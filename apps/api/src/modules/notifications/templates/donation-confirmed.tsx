import { formatGel } from "@fesvebi/shared/money";
import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { Detail } from "./detail";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "დონაცია დადასტურდა";

interface DonationConfirmedProps {
  referenceCode: string;
  /** What really came. It can differ from the pledge. */
  receivedTetri: bigint;
  /** The public page of the round. */
  roundUrl: string;
}

export const donationConfirmedEmail: EmailTemplate<DonationConfirmedProps> = {
  subject: () => TITLE,
  body: ({ referenceCode, receivedTetri, roundUrl }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>ბუღალტერმა შენი გადარიცხვა დაადასტურა:</Paragraph>
      <Detail name="კოდი" value={referenceCode} />
      <Detail name="მიღებული თანხა" value={formatGel(receivedTetri)} />
      <Paragraph style={{ margin: "24px 0" }}>თანხა უკვე ჩანს რაუნდის საჯარო ჯამში.</Paragraph>
      <ActionButton href={roundUrl}>რაუნდის ნახვა</ActionButton>
      <Paragraph style={{ margin: "24px 0 0" }}>ეს არ არის ფორმალური ქვითარი.</Paragraph>
    </EmailLayout>
  ),
};
