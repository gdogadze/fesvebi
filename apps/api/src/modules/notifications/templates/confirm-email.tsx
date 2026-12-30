import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "ელფოსტის დადასტურება";

export const confirmEmailEmail: EmailTemplate<{ link: string; validHours: number }> = {
  subject: () => TITLE,
  body: ({ link, validHours }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        ფესვებზე ამ მისამართით ანგარიში შეიქმნა. მის გასააქტიურებლად დაადასტურე ელფოსტა. ბმული{" "}
        {validHours} საათის განმავლობაში მოქმედებს.
      </Paragraph>
      <ActionButton href={link}>ელფოსტის დადასტურება</ActionButton>
      <Paragraph style={{ margin: "24px 0 0" }}>
        თუ ანგარიში შენ არ შეგიქმნია, ღილაკს ნუ დააჭერ და ამ წერილს ყურადღება არ მიაქციო.
      </Paragraph>
    </EmailLayout>
  ),
};
