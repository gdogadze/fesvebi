import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";
import { TransferDetails, type TransferDetailsProps } from "./transfer-details";

const TITLE = "გადარიცხვის ინსტრუქცია";

interface PledgeCreatedProps extends TransferDetailsProps {
  /** The page of the pledge, with the token. */
  statusUrl: string;
}

export const pledgeCreatedEmail: EmailTemplate<PledgeCreatedProps> = {
  subject: () => TITLE,
  body: ({ statusUrl, ...transfer }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>თანხა ჯერ არ გადარიცხულა. გადარიცხე შენი ბანკიდან ამ რეკვიზიტებით:</Paragraph>
      <TransferDetails {...transfer} />
      <Paragraph>
        შენი ბანკი შეიძლება საკომისიოს იღებდეს. მის ოდენობას წინასწარ ვერ ვადგენთ.
      </Paragraph>
      <ActionButton href={statusUrl}>დონაციის სტატუსი</ActionButton>
      <Paragraph style={{ margin: "24px 0 0" }}>
        თუ დონაცია შენ არ დაგიწყია, ამ წერილს ყურადღება არ მიაქციო.
      </Paragraph>
    </EmailLayout>
  ),
};
