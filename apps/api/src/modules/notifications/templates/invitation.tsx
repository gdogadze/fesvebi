import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "მოწვევა სკოლის პანელში";

interface InvitationProps {
  link: string;
  schoolName: string;
  validHours: number;
}

export const invitationEmail: EmailTemplate<InvitationProps> = {
  subject: () => TITLE,
  body: ({ link, schoolName, validHours }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        სკოლა: <strong>{schoolName}</strong>
      </Paragraph>
      <Paragraph>
        მოწვევის მისაღებად დააჭირეთ ღილაკს და შედით ამავე ელფოსტით. ბმული {validHours} საათის
        განმავლობაში მოქმედებს.
      </Paragraph>
      <ActionButton href={link}>მოწვევის მიღება</ActionButton>
      <Paragraph style={{ margin: "24px 0 0" }}>
        თუ ამ სკოლას არ წარმოადგენთ, ამ წერილს ყურადღება არ მიაქციოთ.
      </Paragraph>
    </EmailLayout>
  ),
};
