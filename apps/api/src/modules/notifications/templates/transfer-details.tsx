import { formatIban } from "@fesvebi/shared/iban";
import { formatGel } from "@fesvebi/shared/money";
import type { TransferInstructions } from "@fesvebi/shared/pledge";
import { Fragment } from "react";
import { Detail } from "./detail";
import { Paragraph } from "./paragraph";
import { PaymentCode } from "./payment-code";

/** Node has the Georgian names of the months, unlike Chrome. */
const day = new Intl.DateTimeFormat("ka", { dateStyle: "long", timeZone: "Asia/Tbilisi" });

export interface TransferDetailsProps {
  referenceCode: string;
  amountTetri: bigint;
  instructions: TransferInstructions;
  /** The last moment for the transfer. */
  deadline: Date;
}

/** What the donor enters in the bank, and until when. */
export function TransferDetails({
  referenceCode,
  amountTetri,
  instructions,
  deadline,
}: TransferDetailsProps) {
  return (
    <>
      <Detail
        name="დანიშნულება"
        value={<Purpose text={instructions.purpose} code={referenceCode} />}
      />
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

/** The code can stand anywhere in the purpose, also more than once. */
function Purpose({ text, code }: { text: string; code: string }) {
  return text.split(code).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <PaymentCode code={code} />}
      {part}
    </Fragment>
  ));
}
