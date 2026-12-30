import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

import { type RoundEmailProps, RoundName } from "./round-name";

const TITLE = "რაუნდი შემოწმებას ელოდება";

export const roundSubmittedEmail: EmailTemplate<RoundEmailProps> = {
  subject: () => TITLE,
  body: ({ schoolName, number, link }) => (
    <EmailLayout title={TITLE}>
      <RoundName schoolName={schoolName} number={number} />
      <Paragraph>სკოლამ რაუნდის პირობები შესამოწმებლად გამოგზავნა.</Paragraph>
      <ActionButton href={link}>რაუნდების ნახვა</ActionButton>
    </EmailLayout>
  ),
};
