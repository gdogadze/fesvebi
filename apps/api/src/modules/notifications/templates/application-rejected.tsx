import type { EmailTemplate } from ".";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";
import { ReviewNote } from "./review-note";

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
      <ReviewNote text={reviewNote} />
    </EmailLayout>
  ),
};
