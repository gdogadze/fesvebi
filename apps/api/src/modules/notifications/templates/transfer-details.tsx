import { formatIban } from "@fesvebi/shared/iban";
import { formatGel } from "@fesvebi/shared/money";
import type { TransferInstructions } from "@fesvebi/shared/pledge";
import { Detail } from "./detail";
import { Paragraph } from "./paragraph";

/** Node has the Georgian names of the months, unlike Chrome. */
const day = new Intl.DateTimeFormat("ka", { dateStyle: "long", timeZone: "Asia/Tbilisi" });

export interface TransferDetailsProps {
  amountTetri: bigint;
  instructions: TransferInstructions;
  /** The last moment for the transfer. */
  deadline: Date;
}

/** What the donor enters in the bank, and until when. */
export function TransferDetails({ amountTetri, instructions, deadline }: TransferDetailsProps) {
  return (
    <>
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
    </>
  );
}
