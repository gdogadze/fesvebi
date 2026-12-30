import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "ანგარიში უკვე გაქვს";

export const accountExistsEmail: EmailTemplate<{ link: string }> = {
  subject: () => TITLE,
  body: ({ link }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>
        ფესვებზე ამ მისამართით რეგისტრაცია სცადეს, მაგრამ ანგარიში უკვე არსებობს. თუ პაროლი არ
        გახსოვს ან ჯერ არ დაგიყენებია, დააყენე ახალი.
      </Paragraph>
      <ActionButton href={link}>პაროლის დაყენება</ActionButton>
      <Paragraph style={{ margin: "24px 0 0" }}>
        თუ რეგისტრაცია შენ არ გიცდია, ამ წერილს ყურადღება არ მიაქციო.
      </Paragraph>
    </EmailLayout>
  ),
};
