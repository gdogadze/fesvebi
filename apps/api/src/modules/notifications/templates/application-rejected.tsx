import { Fragment } from "react";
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
      <Paragraph style={{ margin: 0 }}>
        {/* Not `pre-wrap`: an email client makes the plain text from the HTML and ignores styles. */}
        {reviewNote.split(/\r?\n/).map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <br />}
            {line}
          </Fragment>
        ))}
      </Paragraph>
    </EmailLayout>
  ),
};
