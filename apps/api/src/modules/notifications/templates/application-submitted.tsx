import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "სკოლის ახალი განაცხადი";

/** Holds nothing that the guest wrote: the details and the letter are only in the panel. */
export const applicationSubmittedEmail: EmailTemplate<{ link: string }> = {
  subject: () => TITLE,
  body: ({ link }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        სკოლის წარმომადგენელმა განაცხადი გამოგზავნა. მონაცემებსა და უფლებამოსილების წერილს
        ოპერატორის პანელში ნახავთ.
      </Paragraph>
      <ActionButton href={link}>განაცხადების ნახვა</ActionButton>
    </EmailLayout>
  ),
};
