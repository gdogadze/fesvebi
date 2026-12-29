import { Button, Text } from "react-email";
import type { EmailTemplate } from ".";
import { EmailLayout } from "./layout";
import { palette } from "./palette";

const TITLE = "ფესვებზე შესვლა";
const text = { margin: "0 0 24px", fontSize: "inherit", lineHeight: "inherit" };

export const magicLinkEmail: EmailTemplate<{ link: string; validMinutes: number }> = {
  subject: () => TITLE,
  body: ({ link, validMinutes }) => (
    <EmailLayout title={TITLE}>
      <Text style={text}>
        შესასვლელად დააჭირე ღილაკს. ბმული ერთჯერადია და {validMinutes} წუთის განმავლობაში მოქმედებს.
      </Text>
      <Button
        href={link}
        style={{
          padding: "14px 24px",
          borderRadius: 28,
          backgroundColor: palette.beet,
          color: palette.white,
          fontSize: 18,
          fontWeight: 600,
        }}
      >
        შესვლა
      </Button>
      <Text style={{ ...text, margin: "24px 0 0" }}>
        თუ შესვლა შენ არ მოგითხოვია, ამ წერილს ყურადღება არ მიაქციო.
      </Text>
    </EmailLayout>
  ),
};
