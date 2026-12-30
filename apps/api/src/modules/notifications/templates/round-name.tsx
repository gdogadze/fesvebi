import { Paragraph } from "./paragraph";

export interface RoundEmailProps {
  schoolName: string;
  number: number;
  /** The page of the panel where the reader continues. */
  link: string;
}

/** Which round the email is about. */
export function RoundName({ schoolName, number }: Pick<RoundEmailProps, "schoolName" | "number">) {
  return (
    <Paragraph>
      სკოლა: <strong>{schoolName}</strong>, რაუნდი {number}
    </Paragraph>
  );
}
