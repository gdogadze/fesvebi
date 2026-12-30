import { Text } from "react-email";
import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";

const TITLE = "ფესვებზე შესვლა";
const text = { margin: "0 0 24px", fontSize: "inherit", lineHeight: "inherit" };

export const magicLinkEmail: EmailTemplate<{ link: string; validMinutes: number }> = {
  subject: () => TITLE,
  body: ({ link, validMinutes }) => (
    <EmailLayout title={TITLE}>
      <Text style={text}>
        შესასვლელად დააჭირე ღილაკს. ბმული ერთჯერადია და {validMinutes} წუთის განმავლობაში მოქმედებს.
      </Text>
      <ActionButton href={link}>შესვლა</ActionButton>
      <Text style={{ ...text, margin: "24px 0 0" }}>
        თუ შესვლა შენ არ მოგითხოვია, ამ წერილს ყურადღება არ მიაქციო.
      </Text>
    </EmailLayout>
  ),
};
