import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "ფესვებზე შესვლა";

export const magicLinkEmail: EmailTemplate<{ link: string; validMinutes: number }> = {
  subject: () => TITLE,
  body: ({ link, validMinutes }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        შესასვლელად დააჭირე ღილაკს. ბმული ერთჯერადია და {validMinutes} წუთის განმავლობაში მოქმედებს.
      </Paragraph>
      <ActionButton href={link}>შესვლა</ActionButton>
      <Paragraph style={{ margin: "24px 0 0" }}>
        თუ შესვლა შენ არ მოგითხოვია, ამ წერილს ყურადღება არ მიაქციო.
      </Paragraph>
    </EmailLayout>
  ),
};
