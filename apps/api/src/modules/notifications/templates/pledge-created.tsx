import { formatIban } from "@fesvebi/shared/iban";
import { formatGel } from "@fesvebi/shared/money";
import type { TransferInstructions } from "@fesvebi/shared/pledge";
import type { EmailTemplate } from ".";
import { ActionButton } from "./action-button";
import { EmailLayout } from "./layout";
import { Paragraph } from "./paragraph";

const TITLE = "გადარიცხვის ინსტრუქცია";

/** Node has the Georgian names of the months, unlike Chrome. */
const day = new Intl.DateTimeFormat("ka", { dateStyle: "long", timeZone: "Asia/Tbilisi" });

interface PledgeCreatedProps {
  amountTetri: bigint;
  instructions: TransferInstructions;
  /** The last moment for the transfer. */
  deadline: Date;
  /** The page of the pledge, with the token. */
  statusUrl: string;
}

export const pledgeCreatedEmail: EmailTemplate<PledgeCreatedProps> = {
  subject: () => TITLE,
  body: ({ amountTetri, instructions, deadline, statusUrl }) => (
    <EmailLayout title={TITLE}>
      <Paragraph>თანხა ჯერ არ გადარიცხულა. გადარიცხე შენი ბანკიდან ამ რეკვიზიტებით:</Paragraph>
      <Detail name="დანიშნულება" value={instructions.purpose} />
      <Detail name="თანხა" value={formatGel(amountTetri)} />
      <Detail name="მიმღები" value={instructions.accountHolder} />
      <Detail name="IBAN" value={formatIban(instructions.iban)} />
      <Detail name="ბანკი" value={instructions.bankName} />
      {instructions.treasuryCode && (
        <Detail name="სახაზინო კოდი" value={instructions.treasuryCode} />
      )}
      <Detail name="გადარიცხვის ბოლო დღე" value={day.format(deadline)} />
      <Paragraph style={{ margin: "24px 0" }}>
        დანიშნულებაში კოდი აუცილებლად ჩაწერე. მის გარეშე ბუღალტერი შენს გადარიცხვას ვერ იპოვის.
      </Paragraph>
      <Paragraph>
        შენი ბანკი შეიძლება საკომისიოს იღებდეს. მის ოდენობას წინასწარ ვერ ვადგენთ.
      </Paragraph>
      <ActionButton href={statusUrl}>დონაციის სტატუსი</ActionButton>
      <Paragraph style={{ margin: "24px 0 0" }}>
        თუ დონაცია შენ არ დაგიწყია, ამ წერილს ყურადღება არ მიაქციო.
      </Paragraph>
    </EmailLayout>
  ),
};

function Detail({ name, value }: { name: string; value: string }) {
  return (
    <Paragraph style={{ margin: "0 0 8px" }}>
      {name}: <strong>{value}</strong>
    </Paragraph>
  );
}
