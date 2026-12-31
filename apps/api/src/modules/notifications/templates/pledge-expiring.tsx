import type { EmailTemplate } from ".";
import { Detail } from "./detail";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";
import { PaymentCode } from "./payment-code";
import { TransferDetails, type TransferDetailsProps } from "./transfer-details";

const TITLE = "დონაციის ვადა მალე იწურება";

export const pledgeExpiringEmail: EmailTemplate<TransferDetailsProps> = {
  subject: () => TITLE,
  body: (transfer) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        შენი გადარიცხვა ჯერ არ დადასტურებულა. თუ თანხა უკვე გადარიცხე, მეორედ აღარ გადარიცხო:
        ბუღალტერი მას ბანკის ამონაწერში იპოვის.
      </Paragraph>
      <Paragraph>თუ ჯერ არ გადაგირიცხავს, გადარიცხე შენი ბანკიდან ამ რეკვიზიტებით:</Paragraph>
      <Detail name="კოდი" value={<PaymentCode code={transfer.referenceCode} />} />
      <TransferDetails {...transfer} />
      <Paragraph>დონაციის სტატუსის ბმული პირველ წერილშია.</Paragraph>
      <Paragraph style={{ margin: 0 }}>
        თუ დონაცია შენ არ დაგიწყია, ამ წერილს ყურადღება არ მიაქციო.
      </Paragraph>
    </EmailLayout>
  ),
};
