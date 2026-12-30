import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";
import { ReviewNote } from "./review-note";
import { type RoundEmailProps, RoundName } from "./round-name";

const TITLE = "რაუნდი შესასწორებლად დაბრუნდა";

export const roundRejectedEmail: EmailTemplate<RoundEmailProps & { reviewNote: string }> = {
  subject: () => TITLE,
  body: ({ schoolName, number, link, reviewNote }) => (
    <EmailLayout title={TITLE}>
      <RoundName schoolName={schoolName} number={number} />
      <ReviewNote text={reviewNote} />
      <Paragraph>შეასწორეთ მონახაზი და ხელახლა გაგზავნეთ შემოწმებაზე.</Paragraph>
      <ActionButton href={link}>რაუნდის ნახვა</ActionButton>
    </EmailLayout>
  ),
};
