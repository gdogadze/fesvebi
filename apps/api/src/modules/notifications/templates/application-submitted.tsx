import { Text } from "react-email";
import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";

const TITLE = "სკოლის ახალი განაცხადი";

/** Holds nothing that the guest wrote: the details and the letter are only in the panel. */
export const applicationSubmittedEmail: EmailTemplate<{ link: string }> = {
  subject: () => TITLE,
  body: ({ link }) => (
    <EmailLayout title={TITLE}>
      <Text style={{ margin: "0 0 24px", fontSize: "inherit", lineHeight: "inherit" }}>
        სკოლის წარმომადგენელმა განაცხადი გამოგზავნა. მონაცემებსა და უფლებამოსილების წერილს
        ოპერატორის პანელში ნახავთ.
      </Text>
      <ActionButton href={link}>განაცხადების ნახვა</ActionButton>
    </EmailLayout>
  ),
};
