import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "ახალი პაროლი ფესვებზე";

export const resetPasswordEmail: EmailTemplate<{ link: string; validMinutes: number }> = {
  subject: () => TITLE,
  body: ({ link, validMinutes }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        ახალი პაროლის დასაყენებლად დააჭირე ღილაკს. ბმული ერთჯერადია და {validMinutes} წუთის
        განმავლობაში მოქმედებს.
      </Paragraph>
      <ActionButton href={link}>პაროლის დაყენება</ActionButton>
      <Paragraph style={{ margin: "24px 0 0" }}>
        თუ ახალი პაროლი შენ არ მოგითხოვია, ამ წერილს ყურადღება არ მიაქციო. შენი პაროლი არ შეიცვლება.
      </Paragraph>
    </EmailLayout>
  ),
};
