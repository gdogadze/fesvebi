import type { EmailTemplate } from ".";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "სკოლის განაცხადი არ დამტკიცდა";

interface ApplicationRejectedProps {
  schoolName: string;
  reviewNote: string;
}

export const applicationRejectedEmail: EmailTemplate<ApplicationRejectedProps> = {
  subject: () => TITLE,
  body: ({ schoolName, reviewNote }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        სკოლა: <strong>{schoolName}</strong>
      </Paragraph>
      <Paragraph style={{ margin: "0 0 4px" }}>ოპერატორის შენიშვნა:</Paragraph>
      <Paragraph style={{ margin: 0, whiteSpace: "pre-wrap" }}>{reviewNote}</Paragraph>
    </EmailLayout>
  ),
};
