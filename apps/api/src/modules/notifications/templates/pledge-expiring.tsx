import type { EmailTemplate } from ".";
import { Detail } from "./detail";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";
import { TransferDetails, type TransferDetailsProps } from "./transfer-details";

const TITLE = "დონაციის ვადა მალე იწურება";

interface PledgeExpiringProps extends TransferDetailsProps {
  referenceCode: string;
}

export const pledgeExpiringEmail: EmailTemplate<PledgeExpiringProps> = {
  subject: () => TITLE,
  body: ({ referenceCode, ...transfer }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        შენი გადარიცხვა ჯერ არ დადასტურებულა. თუ თანხა უკვე გადარიცხე, მეორედ აღარ გადარიცხო:
        ბუღალტერი მას ბანკის ამონაწერში იპოვის.
      </Paragraph>
      <Paragraph>თუ ჯერ არ გადაგირიცხავს, გადარიცხე შენი ბანკიდან ამ რეკვიზიტებით:</Paragraph>
      <Detail name="კოდი" value={referenceCode} />
      <TransferDetails {...transfer} />
      <Paragraph style={{ margin: 0 }}>დონაციის სტატუსის ბმული პირველ წერილშია.</Paragraph>
    </EmailLayout>
  ),
};
