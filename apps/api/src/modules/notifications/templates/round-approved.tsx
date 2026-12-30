import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

import { type RoundEmailProps, RoundName } from "./round-name";

const TITLE = "რაუნდი დამტკიცებულია";

export const roundApprovedEmail: EmailTemplate<RoundEmailProps> = {
  subject: () => TITLE,
  body: ({ schoolName, number, link }) => (
    <EmailLayout title={TITLE}>
      <RoundName schoolName={schoolName} number={number} />
      <Paragraph>თანხის შეგროვება რაუნდში მითითებულ თარიღზე დაიწყება.</Paragraph>
      <ActionButton href={link}>რაუნდის ნახვა</ActionButton>
    </EmailLayout>
  ),
};
