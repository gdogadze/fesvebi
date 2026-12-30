import type { EmailTemplate } from ".";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "სკოლის განაცხადი დამტკიცებულია";

export const applicationApprovedEmail: EmailTemplate<{ schoolName: string }> = {
  subject: () => TITLE,
  body: ({ schoolName }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        სკოლა: <strong>{schoolName}</strong>
      </Paragraph>
      <Paragraph style={{ margin: 0 }}>
        სკოლის პანელში შესასვლელად ცალკე წერილით მოწვევა გამოგიგზავნეთ. თუ მას ვერ ხედავთ, შეამოწმეთ
        სპამის საქაღალდე.
      </Paragraph>
    </EmailLayout>
  ),
};
